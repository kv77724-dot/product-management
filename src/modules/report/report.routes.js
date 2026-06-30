'use strict';

const { Router } = require('express');
const reportController = require('./report.controller');
const validate = require('../../middlewares/validate.middleware');
const { productReportSchema } = require('./report.validation');

const router = Router();

/**
 * @openapi
 * /api/reports/products:
 *   get:
 *     tags: [Reports]
 *     summary: Download products as a streamed CSV report
 *     description: >
 *       Streams matching products straight from a PostgreSQL server-side cursor
 *       into the CSV response (pg-query-stream → fast-csv → response), with
 *       end-to-end backpressure. Memory usage stays flat regardless of row count.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: categoryId, schema: { type: string, format: uuid } }
 *       - { in: query, name: productId, schema: { type: string, format: uuid } }
 *       - { in: query, name: from, schema: { type: string, format: date-time } }
 *       - { in: query, name: to, schema: { type: string, format: date-time } }
 *       - { in: query, name: minPrice, schema: { type: number } }
 *       - { in: query, name: maxPrice, schema: { type: number } }
 *       - { in: query, name: limit, schema: { type: integer } }
 *     responses:
 *       200:
 *         description: CSV file stream
 *         content:
 *           text/csv:
 *             schema: { type: string, format: binary }
 */
router.get('/products', validate(productReportSchema), reportController.products);

module.exports = router;
