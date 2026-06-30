'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const uploadDir = path.resolve(process.cwd(), env.upload.dir);
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `${unique}${path.extname(file.originalname).toLowerCase()}`);
  },
});

// Reject anything that is not a .csv up front (defence in depth — headers are
// re-validated by the bulk upload service before processing).
function fileFilter(_req, file, cb) {
  const isCsv =
    path.extname(file.originalname).toLowerCase() === '.csv' &&
    ['text/csv', 'application/vnd.ms-excel', 'application/octet-stream', 'text/plain'].includes(
      file.mimetype
    );
  if (!isCsv) {
    return cb(ApiError.badRequest('Only .csv files are allowed'));
  }
  cb(null, true);
}

const uploadCsv = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.upload.maxSizeMb * 1024 * 1024, files: 1 },
});

module.exports = { uploadCsv, uploadDir };
