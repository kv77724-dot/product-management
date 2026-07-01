"use strict";

const fs = require("fs");
const csv = require("csv-parser");
const bulkUploadRepository = require("./bulkUpload.repository");
const { csvRowSchema } = require("./bulkUpload.validation");
const env = require("../../config/env");
const logger = require("../../config/logger");

const BATCH_SIZE = env.upload.batchSize;

function normalize(name) {
  return String(name).trim().toLowerCase();
}

function validateRow(row) {
  const parsed = csvRowSchema.safeParse(row);

  if (!parsed.success) {
    return { ok: false, reasons: parsed.error.issues.map((i) => i.message) };
  }

  const { productName, categoryName, price, imageUrl } = parsed.data;
  return {
    ok: true,
    reasons: [],
    value: {
      productName,
      price,
      imageUrl: imageUrl || null,
      categoryName,
      normalizedCategory: normalize(categoryName),
    },
  };
}

async function resolveCategoryIds(validRows, categoryCache, userId) {
  const needed = [
    ...new Set(validRows.map((r) => r.normalizedCategory)),
  ].filter((n) => !categoryCache.has(n));

  if (needed.length > 0) {
    const existing =
      await bulkUploadRepository.findActiveCategoriesByNames(needed);
    for (const c of existing) categoryCache.set(c.normalizedName, c.id);

    const stillMissing = needed.filter((n) => !categoryCache.has(n));
    if (stillMissing.length > 0) {

      const display = new Map();
      for (const r of validRows) {
        if (!display.has(r.normalizedCategory))
          display.set(r.normalizedCategory, r.categoryName);
      }
      const prisma = require("../../config/prisma");
      await prisma.category.createMany({
        data: stillMissing.map((n) => ({
          categoryName: display.get(n),
          normalizedName: n,
          createdBy: userId,
        })),
        skipDuplicates: true,
      });
      const created =
        await bulkUploadRepository.findActiveCategoriesByNames(stillMissing);
      for (const c of created) categoryCache.set(c.normalizedName, c.id);
    }
  }
}

async function processBatch(uploadId, userId, batch, categoryCache) {
  const validated = batch.map((entry) => ({
    ...entry,
    result: validateRow(entry.row),
  }));

  const valid = validated
    .filter((v) => v.result.ok)
    .map((v) => ({ ...v.result.value, rowNumber: v.rowNumber }));
  const invalid = validated.filter((v) => !v.result.ok);

  let successCount = 0;
  const failedItems = invalid.map((v) => ({
    uploadId,
    rowNumber: v.rowNumber,
    failureReasons: v.result.reasons,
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
          failureReasons: ["Failed to resolve category"],
          rawData: {
            productName: r.productName,
            price: r.price,
            categoryName: r.categoryName,
          },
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

async function processUpload(upload) {
  const { id: uploadId, storedPath, createdBy: userId } = upload;
  const categoryCache = new Map();

  await bulkUploadRepository.update(uploadId, {
    status: "IN_PROGRESS",
    startedAt: new Date(),
  });
  logger.info({ uploadId }, "Bulk upload processing started");

  let batch = [];
  let rowNumber = 0;
  let totalSuccess = 0;
  let totalFailed = 0;

  try {
    const stream = fs
      .createReadStream(storedPath)
      .pipe(csv({ mapHeaders: ({ header }) => header.trim() }));

    for await (const row of stream) {
      rowNumber += 1;
      batch.push({ rowNumber, row });
      if (batch.length >= BATCH_SIZE) {
        const { success, failed } = await processBatch(uploadId, userId, batch, categoryCache);
        totalSuccess += success;
        totalFailed += failed;
        batch = [];
      }
    }

    if (batch.length > 0) {
      const { success, failed } = await processBatch(uploadId, userId, batch, categoryCache);
      totalSuccess += success;
      totalFailed += failed;
      batch = [];
    }

    const finalStatus = totalFailed === 0 ? "SUCCESS" : "PARTIAL_SUCCESS";
    await bulkUploadRepository.update(uploadId, {
      status: finalStatus,
      totalRows: rowNumber,
      finishedAt: new Date(),
    });

    logger.info(
      { uploadId, totalRows: rowNumber, totalSuccess, totalFailed },
      "Bulk upload finished",
    );
  } catch (err) {
    logger.error({ uploadId, err }, "Bulk upload failed unexpectedly");
    await bulkUploadRepository.update(uploadId, {
      status: "FAILED",
      errorMessage: err.message?.slice(0, 500) || "Unexpected error",
      totalRows: rowNumber,
      finishedAt: new Date(),
    });
  } finally {

    fs.promises.unlink(storedPath).catch(() => {});
  }
}

module.exports = { processUpload, validateRow };
