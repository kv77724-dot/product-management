'use strict';

const { Router } = require('express');
const productController = require('./product.controller');
const validate = require('../../middlewares/validate.middleware');
const { createSchema, updateSchema, listSchema, idParam } = require('./product.validation');

const router = Router();

/**
 * @openapi
 * /api/products:
 *   get:
 *     tags: [Products]
 *     summary: List products (pagination, search, filter, sort)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: categoryId, schema: { type: string, format: uuid } }
 *       - { in: query, name: minPrice, schema: { type: number } }
 *       - { in: query, name: maxPrice, schema: { type: number } }
 *       - { in: query, name: sortBy, schema: { type: string, enum: [createdAt, productName, price] } }
 *       - { in: query, name: sortOrder, schema: { type: string, enum: [asc, desc] } }
 *     responses:
 *       200: { description: List of products }
 *   post:
 *     tags: [Products]
 *     summary: Create a product
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [productName, price, categoryId]
 *             properties:
 *               productName: { type: string, example: iPhone 15 }
 *               price: { type: number, example: 999.99 }
 *               categoryId: { type: string, format: uuid }
 *               imageUrl: { type: string, example: https://cdn.example.com/p.jpg }
 *     responses:
 *       201: { description: Created }
 */
router.get('/', validate(listSchema), productController.list);
router.post('/', validate(createSchema), productController.create);

/**
 * @openapi
 * /api/products/{id}:
 *   get:
 *     tags: [Products]
 *     summary: Get a product by id
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string, format: uuid } }]
 *     responses: { 200: { description: OK }, 404: { description: Not found } }
 *   put:
 *     tags: [Products]
 *     summary: Update a product (owner only)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string, format: uuid } }]
 *     responses: { 200: { description: Updated }, 403: { description: Not owner } }
 *   delete:
 *     tags: [Products]
 *     summary: Soft-delete a product (owner only)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string, format: uuid } }]
 *     responses: { 200: { description: Deleted }, 403: { description: Not owner } }
 */
router.get('/:id', validate(idParam), productController.getById);
router.put('/:id', validate(updateSchema), productController.update);
router.delete('/:id', validate(idParam), productController.remove);

module.exports = router;
