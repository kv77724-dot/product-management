'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');

// Global limiter. Disabled in tests to keep them deterministic.
const apiRateLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

module.exports = apiRateLimiter;
