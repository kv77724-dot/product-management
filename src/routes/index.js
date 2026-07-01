'use strict';

const { Router } = require('express');
const authenticate = require('../middlewares/auth.middleware');
const { authRateLimiter, userRateLimiter } = require('../middlewares/rateLimiter');

const authRoutes = require('../modules/auth/auth.routes');
const categoryRoutes = require('../modules/category/category.routes');
const productRoutes = require('../modules/product/product.routes');
const bulkUploadRoutes = require('../modules/bulkUpload/bulkUpload.routes');
const reportRoutes = require('../modules/report/report.routes');

const router = Router();

// Public — per-IP limit (brute-force guard; no user yet).
router.use('/auth', authRateLimiter, authRoutes);

// Everything below requires a valid JWT, then a per-user rate limit
// (authenticate runs first so req.user is set for the limiter's key).
router.use('/categories', authenticate, userRateLimiter, categoryRoutes);
router.use('/products', authenticate, userRateLimiter, productRoutes);
router.use('/bulk-uploads', authenticate, userRateLimiter, bulkUploadRoutes);
router.use('/reports', authenticate, userRateLimiter, reportRoutes);

module.exports = router;
