'use strict';

const fs = require('fs');
const readline = require('readline');
const bulkUploadRepository = require('./bulkUpload.repository');
const { processUpload } = require('./bulkUpload.processor');
const { REQUIRED_HEADERS } = require('./bulkUpload.validation');
const ApiError = require('../../utils/ApiError');
const { getPaginationParams, buildMeta } = require('../../utils/pagination');
const logger = require('../../config/logger');

// Reads only the first line of the CSV to validate headers without loading the file.
async function readHeaderLine(filePath) {
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    rl.close();
    return line;
  }
  return '';
}

function parseHeaders(line) {
  return line
    .replace(/^﻿/, '') // strip BOM
    .split(',')
    .map((h) => h.trim());
}

const bulkUploadService = {
  async createUpload(file, userId) {
    if (!file) throw ApiError.badRequest('A CSV file is required (field name: "file")');

    // Validate required headers up front; reject before creating a job.
    const headerLine = await readHeaderLine(file.path);
    const headers = parseHeaders(headerLine);
    const missing = REQUIRED_HEADERS.filter((h) => !headers.includes(h));
    if (missing.length > 0) {
      await fs.promises.unlink(file.path).catch(() => {});
      throw ApiError.badRequest(`CSV is missing required header(s): ${missing.join(', ')}`, {
        required: REQUIRED_HEADERS,
        found: headers,
      });
    }

    const upload = await bulkUploadRepository.create({
      status: 'NOT_STARTED',
      originalName: file.originalname,
      storedPath: file.path,
      fileSizeBytes: file.size,
      createdBy: userId,
    });

    // Fire-and-forget background processing so the request returns immediately.
    setImmediate(() => {
      processUpload(upload).catch((err) =>
        logger.error({ uploadId: upload.id, err }, 'Background processor crashed')
      );
    });

    return { uploadId: upload.id, status: upload.status };
  },

  async getStatus(id, userId) {
    const upload = await bulkUploadRepository.findById(id);
    if (!upload) throw ApiError.notFound('Upload not found');
    if (upload.createdBy !== userId) {
      throw ApiError.forbidden('You can only view your own uploads');
    }
    return {
      uploadId: upload.id,
      status: upload.status,
      originalName: upload.originalName,
      totalRows: upload.totalRows,
      processedRows: upload.processedRows,
      successRows: upload.successRows,
      failedRows: upload.failedRows,
      errorMessage: upload.errorMessage,
      startedAt: upload.startedAt,
      finishedAt: upload.finishedAt,
      createdAt: upload.createdAt,
    };
  },

  async listFailedItems(id, userId, query) {
    const upload = await bulkUploadRepository.findById(id);
    if (!upload) throw ApiError.notFound('Upload not found');
    if (upload.createdBy !== userId) {
      throw ApiError.forbidden('You can only view your own uploads');
    }
    const { skip, take, page, limit } = getPaginationParams(query);
    const { items, total } = await bulkUploadRepository.listFailedItems(id, { skip, take });
    return { items, meta: buildMeta({ page, limit, total }) };
  },
};

module.exports = bulkUploadService;
