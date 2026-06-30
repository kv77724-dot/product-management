'use strict';

const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/ApiResponse');
const categoryService = require('./category.service');

const categoryController = {
  create: asyncHandler(async (req, res) => {
    const category = await categoryService.create(req.body, req.user.id);
    sendSuccess(res, { statusCode: 201, message: 'Category created', data: category });
  }),

  list: asyncHandler(async (req, res) => {
    const { items, meta } = await categoryService.list(req.query);
    sendSuccess(res, { message: 'Categories fetched', data: items, meta });
  }),

  getById: asyncHandler(async (req, res) => {
    const category = await categoryService.getById(req.params.id);
    sendSuccess(res, { message: 'Category fetched', data: category });
  }),

  update: asyncHandler(async (req, res) => {
    const category = await categoryService.update(req.params.id, req.body, req.user.id);
    sendSuccess(res, { message: 'Category updated', data: category });
  }),

  remove: asyncHandler(async (req, res) => {
    await categoryService.remove(req.params.id, req.user.id);
    sendSuccess(res, { message: 'Category deleted', data: { id: req.params.id } });
  }),
};

module.exports = categoryController;
