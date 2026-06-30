'use strict';

const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/ApiResponse');
const productService = require('./product.service');

const productController = {
  create: asyncHandler(async (req, res) => {
    const product = await productService.create(req.body, req.user.id);
    sendSuccess(res, { statusCode: 201, message: 'Product created', data: product });
  }),

  list: asyncHandler(async (req, res) => {
    const { items, meta } = await productService.list(req.query);
    sendSuccess(res, { message: 'Products fetched', data: items, meta });
  }),

  getById: asyncHandler(async (req, res) => {
    const product = await productService.getById(req.params.id);
    sendSuccess(res, { message: 'Product fetched', data: product });
  }),

  update: asyncHandler(async (req, res) => {
    const product = await productService.update(req.params.id, req.body, req.user.id);
    sendSuccess(res, { message: 'Product updated', data: product });
  }),

  remove: asyncHandler(async (req, res) => {
    await productService.remove(req.params.id, req.user.id);
    sendSuccess(res, { message: 'Product deleted', data: { id: req.params.id } });
  }),
};

module.exports = productController;
