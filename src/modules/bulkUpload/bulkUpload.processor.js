'use strict';

const fs = require('fs');
const csv = require('csv-parser');
const bulkUploadRepository = require('./bulkUpload.repository');
const { REQUIRED_HEADERS } = require('./bulkUpload.validation');
const env = require('../../config/env');
const logger = require('../../config/logger');

const BATCH_SIZE = env.upload.batchSize;

function normalize(name) {
  return String(name).trim().toLowerCase();
}

// Validate one parsed CSV row. Returns { ok, value?, reason? }.
function validateRow(row) {
  const productName = (row.productName || '').trim();
  const categoryName = (row.categoryName || '').trim();
  const imageUrl = (row.imageUrl || '').trim();
  const priceRaw = (row.price || '').trim();

  if (!productName) return { ok: false, reason: 'productName is required' };
  if (!categoryName) return { ok: false, reason: 'categoryName is required' };

  const price = Number(priceRaw);
  if (!priceRaw || Number.isNaN(price) || price <= 0) {
    return { ok: false, reason: `price must be a positive number (got "${priceRaw}")` };
  }
  if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
    return { ok: false, reason: 'imageUrl must be a valid http(s) URL' };
  }

  return {
    ok: true,
    value: { productName, price, imageUrl: imageUrl || null, categoryName, normalizedCategory: normalize(categoryName) },
  };
}

/**
 * Resolves category names to ids, auto-creating any that don't exist yet
 * (owned by the uploader). Uses & updates a shared cache map across batches.
 */
async function resolveCategoryIds(validRows, categoryCache, userId) {
  const needed = [...new Set(validRows.map((r) => r.normalizedCategory))].filter(
    (n) => !categoryCache.has(n)
  );

  if (needed.length > 0) {
    const existing = await bulkUploadRepository.findActiveCategoriesByNames(needed);
    for (const c of existing) categoryCache.set(c.normalizedName, c.id);

    const stillMissing = needed.filter((n) => !categoryCache.has(n));
    if (stillMissing.length > 0) {
      // Build display names from the first row that used each normalized name.
      const display = new Map();
      for (const r of validRows) {
        if (!display.has(r.normalizedCategory)) display.set(r.normalizedCategory, r.categoryName);
      }
      const prisma = require('../../config/prisma');
      await prisma.category.createMany({
        data: stillMissing.map((n) => ({
          categoryName: display.get(n),
          normalizedName: n,
          createdBy: userId,
        })),
        skipDuplicates: true,
      });
      const created = await bulkUploadRepository.findActiveCategoriesByNames(stillMissing);
      for (const c of created) categoryCache.set(c.normalizedName, c.id);
    }
  }
}

/**
 * Processes one batch: resolve categories, bulk-insert valid products,
 * persist failed rows, and bump progress counters atomically.
 */
async function processBatch(uploadId, userId, batch, categoryCache) {
  const validated = batch.map((entry) => ({ ...entry, result: validateRow(entry.row) }));

  const valid = validated.filter((v) => v.result.ok).map((v) => ({ ...v.result.value, rowNumber: v.rowNumber }));
  const invalid = validated.filter((v) => !v.result.ok);

  let successCount = 0;
  const failedItems = invalid.map((v) => ({
    uploadId,
    rowNumber: v.rowNumber,
    failureReason: v.result.reason,
    rawData: v.row,
  }));

  if (valid.length > 0) {
    await resolveCategoryIds(valid, categoryCache, userId);

    const productData = [];
    for (const r of valid) {
      const categoryId = categoryCache.get(r.normalizedCategory);
      if (!categoryId) {
        failedItems.push({
          uploadId,
          rowNumber: r.rowNumber,
          failureReason: 'Failed to resolve category',
          rawData: { productName: r.productName, price: r.price, categoryName: r.categoryName },
        });
        continue;
      }
      productData.push({
        productName: r.productName,
        price: r.price,
        imageUrl: r.imageUrl,
        categoryId,
        createdBy: userId,
      });
    }

    if (productData.length > 0) {
      await bulkUploadRepository.createManyProducts(productData);
      successCount = productData.length;
    }
  }

  await bulkUploadRepository.createManyFailedItems(failedItems);
  await bulkUploadRepository.incrementCounters(uploadId, {
    processed: batch.length,
    success: successCount,
    failed: failedItems.length,
  });

  return { success: successCount, failed: failedItems.length };
}

/**
 * Streams the CSV file from disk and processes it in batches. Designed to run
 * in the background (fire-and-forget) so the HTTP request can return the
 * uploadId immediately. Updates BulkUpload status throughout.
 */
async function processUpload(upload) {
  const { id: uploadId, storedPath, createdBy: userId } = upload;
  const categoryCache = new Map();

  await bulkUploadRepository.update(uploadId, {
    status: 'IN_PROGRESS',
    startedAt: new Date(),
  });
  logger.info({ uploadId }, 'Bulk upload processing started');

  let batch = [];
  let rowNumber = 0; // data row counter (excludes header)
  let totalSuccess = 0;
  let totalFailed = 0;

  try {
    await new Promise((resolve, reject) => {
      const stream = fs.createReadStream(storedPath).pipe(
        csv({ mapHeaders: ({ header }) => header.trim() })
      );

      // Async batch flush with stream pause/resume = backpressure.
      const flush = async () => {
        if (batch.length === 0) return;
        const current = batch;
        batch = [];
        stream.pause();
        try {
          const { success, failed } = await processBatch(uploadId, userId, current, categoryCache);
          totalSuccess += success;
          totalFailed += failed;
          stream.resume();
        } catch (err) {
          reject(err);
        }
      };

      stream.on('data', (row) => {
        rowNumber += 1;
        batch.push({ rowNumber, row });
        if (batch.length >= BATCH_SIZE) {
          flush();
        }
      });

      stream.on('end', async () => {
        try {
          await flush();
          resolve();
        } catch (err) {
          reject(err);
        }
      });

      stream.on('error', reject);
    });

    // A job that simply finishes is SUCCESS (no row failures) or PARTIAL_SUCCESS
    // (one or more rows failed validation/insert — even if ALL rows failed).
    // FAILED is reserved for unexpected job-level errors (caught below).
    const finalStatus = totalFailed === 0 ? 'SUCCESS' : 'PARTIAL_SUCCESS';
    await bulkUploadRepository.update(uploadId, {
      status: finalStatus,
      totalRows: rowNumber,
      finishedAt: new Date(),
    });

    logger.info({ uploadId, totalRows: rowNumber, totalSuccess, totalFailed }, 'Bulk upload finished');
  } catch (err) {
    logger.error({ uploadId, err }, 'Bulk upload failed unexpectedly');
    await bulkUploadRepository.update(uploadId, {
      status: 'FAILED',
      errorMessage: err.message?.slice(0, 500) || 'Unexpected error',
      totalRows: rowNumber,
      finishedAt: new Date(),
    });
  } finally {
    // Best-effort cleanup of the uploaded file.
    fs.promises.unlink(storedPath).catch(() => {});
  }
}

module.exports = { processUpload, validateRow };
