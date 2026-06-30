'use strict';

const { Router } = require('express');
const authenticate = require('../middlewares/auth.middleware');

const authRoutes = require('../modules/auth/auth.routes');
const categoryRoutes = require('../modules/category/category.routes');
const productRoutes = require('../modules/product/product.routes');
const bulkUploadRoutes = require('../modules/bulkUpload/bulkUpload.routes');
const reportRoutes = require('../modules/report/report.routes');

const router = Router();

// Public
router.use('/auth', authRoutes);

// Everything below requires a valid JWT.
router.use('/categories', authenticate, categoryRoutes);
router.use('/products', authenticate, productRoutes);
router.use('/bulk-uploads', authenticate, bulkUploadRoutes);
router.use('/reports', authenticate, reportRoutes);

module.exports = router;
