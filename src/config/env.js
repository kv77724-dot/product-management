'use strict';

require('dotenv').config();

function required(key) {
  const value = process.env[key];
  if (value === undefined || value === '') {
    // Allow tests to run without a real secret by falling back where safe.
    if (process.env.NODE_ENV === 'test') return undefined;
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isTest: process.env.NODE_ENV === 'test',
  isProd: process.env.NODE_ENV === 'production',
  port: parseInt(process.env.PORT || '3000', 10),

  databaseUrl: process.env.DATABASE_URL || required('DATABASE_URL'),

  jwt: {
    secret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'test' ? 'test-secret' : required('JWT_SECRET')),
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },

  bcryptSaltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10),

  upload: {
    dir: process.env.UPLOAD_DIR || 'uploads',
    maxSizeMb: parseInt(process.env.MAX_UPLOAD_SIZE_MB || '20', 10),
    batchSize: parseInt(process.env.BULK_BATCH_SIZE || '500', 10),
  },

  report: {
    cursorBatchSize: parseInt(process.env.REPORT_CURSOR_BATCH_SIZE || '500', 10),
    maxRows: parseInt(process.env.REPORT_MAX_ROWS || '100000', 10),
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    userMax: parseInt(process.env.RATE_LIMIT_MAX || '300', 10), // per authenticated user
    authMax: parseInt(process.env.RATE_LIMIT_AUTH_MAX || '50', 10), // per IP on /auth
  },
};

module.exports = env;
