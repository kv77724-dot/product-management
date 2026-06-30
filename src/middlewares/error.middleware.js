'use strict';

const multer = require('multer');
const ApiError = require('../utils/ApiError');
const logger = require('../config/logger');
const env = require('../config/env');

// 404 for unmatched routes.
function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// Maps Prisma's known error codes to clean HTTP responses.
function mapPrismaError(err) {
  if (err && err.code === 'P2002') {
    return ApiError.conflict('A record with the same unique value already exists');
  }
  if (err && err.code === 'P2025') {
    return ApiError.notFound('Record not found');
  }
  if (err && err.code === 'P2003') {
    return ApiError.badRequest('Related record does not exist (foreign key constraint)');
  }
  return null;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  // Multer (upload) errors -> 400/413
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    err = new ApiError(status, `Upload error: ${err.message}`);
  }

  // Prisma errors -> mapped
  const mapped = mapPrismaError(err);
  if (mapped) err = mapped;

  const isOperational = err instanceof ApiError && err.isOperational;
  const statusCode = isOperational ? err.statusCode : 500;
  const message = isOperational ? err.message : 'Internal server error';

  if (statusCode >= 500) {
    logger.error({ err, path: req.originalUrl, method: req.method }, 'Unhandled error');
  } else {
    logger.warn({ msg: err.message, path: req.originalUrl }, 'Request error');
  }

  // If response already started (e.g. mid-stream CSV), just terminate.
  if (res.headersSent) {
    return res.destroy(err);
  }

  const body = { success: false, message };
  if (err.details) body.errors = err.details;
  if (!env.isProd && statusCode >= 500) body.stack = err.stack;

  res.status(statusCode).json(body);
}

module.exports = { notFound, errorHandler };
