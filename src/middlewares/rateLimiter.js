'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');

let ipKeyGenerator = (ip) => ip;
try {
  if (typeof rateLimit.ipKeyGenerator === 'function') ipKeyGenerator = rateLimit.ipKeyGenerator;
} catch {

}

const base = {
  windowMs: env.rateLimit.windowMs,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  message: { success: false, message: 'Too many requests, please try again later.' },
};

const authRateLimiter = rateLimit({
  ...base,
  max: env.rateLimit.authMax,
});

const userRateLimiter = rateLimit({
  ...base,
  max: env.rateLimit.userMax,

  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip)),
});

module.exports = { authRateLimiter, userRateLimiter };
