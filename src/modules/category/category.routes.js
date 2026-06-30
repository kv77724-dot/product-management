'use strict';

const { Router } = require('express');
const categoryController = require('./category.controller');
const validate = require('../../middlewares/validate.middleware');
const { createSchema, updateSchema, listSchema, idParam } = require('./category.validation');

const router = Router();

/**
 * @openapi
 * /api/categories:
 *   get:
 *     tags: [Categories]
 *     summary: List categories (paginated, searchable, sortable)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: sortBy, schema: { type: string, enum: [createdAt, categoryName] } }
 *       - { in: query, name: sortOrder, schema: { type: string, enum: [asc, desc] } }
 *     responses:
 *       200: { description: List of categories }
 *   post:
 *     tags: [Categories]
 *     summary: Create a category
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [categoryName]
 *             properties: { categoryName: { type: string, example: Electronics } }
 *     responses:
 *       201: { description: Created }
 *       409: { description: Duplicate name }
 */
router.get('/', validate(listSchema), categoryController.list);
router.post('/', validate(createSchema), categoryController.create);

/**
 * @openapi
 * /api/categories/{id}:
 *   get:
 *     tags: [Categories]
 *     summary: Get a category by id
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string, format: uuid } }]
 *     responses: { 200: { description: OK }, 404: { description: Not found } }
 *   put:
 *     tags: [Categories]
 *     summary: Update a category (owner only)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string, format: uuid } }]
 *     responses: { 200: { description: Updated }, 403: { description: Not owner } }
 *   delete:
 *     tags: [Categories]
 *     summary: Soft-delete a category (owner only)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string, format: uuid } }]
 *     responses: { 200: { description: Deleted }, 403: { description: Not owner } }
 */
router.get('/:id', validate(idParam), categoryController.getById);
router.put('/:id', validate(updateSchema), categoryController.update);
router.delete('/:id', validate(idParam), categoryController.remove);

module.exports = router;
