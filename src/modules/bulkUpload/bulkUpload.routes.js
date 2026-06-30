'use strict';

const { Router } = require('express');
const bulkUploadController = require('./bulkUpload.controller');
const validate = require('../../middlewares/validate.middleware');
const { uploadCsv } = require('../../middlewares/upload.middleware');
const { idParam, listFailedSchema } = require('./bulkUpload.validation');

const router = Router();

/**
 * @openapi
 * /api/bulk-uploads:
 *   post:
 *     tags: [Bulk Upload]
 *     summary: Upload a CSV of products for async processing
 *     description: >
 *       Validates file type (.csv), size (<=20MB) and required headers
 *       (productName, price, imageUrl, categoryName), stores the file, creates a
 *       BulkUpload record, and returns an uploadId immediately (HTTP 202).
 *       Processing happens in the background in batches; poll the status endpoint.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file: { type: string, format: binary }
 *     responses:
 *       202: { description: Accepted; returns uploadId }
 *       400: { description: Invalid file / missing headers }
 *       413: { description: File too large }
 */
router.post('/', uploadCsv.single('file'), bulkUploadController.upload);

/**
 * @openapi
 * /api/bulk-uploads/{id}:
 *   get:
 *     tags: [Bulk Upload]
 *     summary: Poll upload status and progress counters
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string, format: uuid } }]
 *     responses:
 *       200: { description: Status (NOT_STARTED | IN_PROGRESS | SUCCESS | PARTIAL_SUCCESS | FAILED) }
 */
router.get('/:id', validate(idParam), bulkUploadController.status);

/**
 * @openapi
 * /api/bulk-uploads/{id}/failed-items:
 *   get:
 *     tags: [Bulk Upload]
 *     summary: List row-level failures for an upload (paginated)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 50 } }
 *     responses:
 *       200: { description: Failed rows with failureReasons (array) and raw data }
 */
router.get('/:id/failed-items', validate(listFailedSchema), bulkUploadController.failedItems);

module.exports = router;
