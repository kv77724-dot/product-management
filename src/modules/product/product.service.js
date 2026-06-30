'use strict';

const productRepository = require('./product.repository');
const categoryRepository = require('../category/category.repository');
const ApiError = require('../../utils/ApiError');
const { getPaginationParams, buildMeta } = require('../../utils/pagination');

async function assertCategoryExists(categoryId) {
  const category = await categoryRepository.findActiveById(categoryId);
  if (!category) throw ApiError.badRequest('categoryId does not reference an existing category');
  return category;
}

// Fetch a product, distinguishing "never existed" (404) from "soft-deleted" (410).
async function findActiveOrThrow(id) {
  const product = await productRepository.findById(id);
  if (!product) throw ApiError.notFound('Product not found');
  if (product.deletedAt) throw ApiError.gone('Product has already been deleted');
  return product;
}

const productService = {
  async create(input, userId) {
    await assertCategoryExists(input.categoryId);
    return productRepository.create({
      productName: input.productName.trim(),
      price: input.price,
      imageUrl: input.imageUrl ?? null,
      categoryId: input.categoryId,
      createdBy: userId,
    });
  },

  async getById(id) {
    return findActiveOrThrow(id);
  },

  async list(query) {
    const { skip, take, page, limit } = getPaginationParams(query);

    const where = { deletedAt: null };
    if (query.search) where.productName = { contains: query.search, mode: 'insensitive' };
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.price = {};
      if (query.minPrice !== undefined) where.price.gte = query.minPrice;
      if (query.maxPrice !== undefined) where.price.lte = query.maxPrice;
    }

    const orderBy = { [query.sortBy]: query.sortOrder };
    const { items, total } = await productRepository.list({ where, skip, take, orderBy });
    return { items, meta: buildMeta({ page, limit, total }) };
  },

  async update(id, input, userId) {
    const product = await findActiveOrThrow(id);
    if (product.createdBy !== userId) {
      throw ApiError.forbidden('You can only update products you created');
    }
    if (input.categoryId && input.categoryId !== product.categoryId) {
      await assertCategoryExists(input.categoryId);
    }

    const data = {};
    if (input.productName !== undefined) data.productName = input.productName.trim();
    if (input.price !== undefined) data.price = input.price;
    if (input.categoryId !== undefined) data.categoryId = input.categoryId;
    if (input.imageUrl !== undefined) data.imageUrl = input.imageUrl;

    return productRepository.update(id, data);
  },

  async remove(id, userId) {
    const product = await findActiveOrThrow(id);
    if (product.createdBy !== userId) {
      throw ApiError.forbidden('You can only delete products you created');
    }
    await productRepository.softDelete(id);
  },
};

module.exports = productService;
