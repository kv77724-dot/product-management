'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');

// v7 helper that normalizes IPv6 addresses for use as a rate-limit key.
// Fall back to the raw IP if an older version doesn't export it.
let ipKeyGenerator = (ip) => ip;
try {
  if (typeof rateLimit.ipKeyGenerator === 'function') ipKeyGenerator = rateLimit.ipKeyGenerator;
} catch {
  /* keep fallback */
}

const base = {
  windowMs: env.rateLimit.windowMs,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest, // no limiting during automated tests
  message: { success: false, message: 'Too many requests, please try again later.' },
};

/**
 * Per-IP limiter for the public auth routes (signup/login). Keyed by IP because
 * there is no authenticated user yet — this is the brute-force / abuse guard.
 */
const authRateLimiter = rateLimit({
  ...base,
  max: env.rateLimit.authMax,
});

/**
 * Per-authenticated-user limiter for protected routes. MUST be mounted AFTER the
 * auth middleware so req.user is populated. Each user gets an independent bucket,
 * so one busy client can't exhaust the limit for everyone on the same IP.
 */
const userRateLimiter = rateLimit({
  ...base,
  max: env.rateLimit.userMax,
  // Key by user id, with an IPv6-safe IP fallback for the rare unauthenticated case.
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip)),
});

module.exports = { authRateLimiter, userRateLimiter };
