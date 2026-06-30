'use strict';

const categoryRepository = require('./category.repository');
const ApiError = require('../../utils/ApiError');
const { getPaginationParams, buildMeta } = require('../../utils/pagination');

function normalize(name) {
  return name.trim().toLowerCase();
}

// Fetch a category, distinguishing "never existed" (404) from "soft-deleted" (410).
async function findActiveOrThrow(id) {
  const category = await categoryRepository.findById(id);
  if (!category) throw ApiError.notFound('Category not found');
  if (category.deletedAt) throw ApiError.gone('Category has already been deleted');
  return category;
}

const categoryService = {
  async create({ categoryName }, userId) {
    const normalizedName = normalize(categoryName);

    // App-level guard in addition to the DB partial unique index.
    const clash = await categoryRepository.findActiveByNormalizedName(normalizedName);
    if (clash) throw ApiError.conflict('A category with this name already exists');

    return categoryRepository.create({
      categoryName: categoryName.trim(),
      normalizedName,
      createdBy: userId,
    });
  },

  async getById(id) {
    return findActiveOrThrow(id);
  },

  async list(query) {
    const { skip, take, page, limit } = getPaginationParams(query);
    const where = { deletedAt: null };
    if (query.search) {
      where.categoryName = { contains: query.search, mode: 'insensitive' };
    }
    const orderBy = { [query.sortBy]: query.sortOrder };
    const { items, total } = await categoryRepository.list({ where, skip, take, orderBy });
    return { items, meta: buildMeta({ page, limit, total }) };
  },

  async update(id, { categoryName }, userId) {
    const category = await findActiveOrThrow(id);
    if (category.createdBy !== userId) {
      throw ApiError.forbidden('You can only update categories you created');
    }

    const normalizedName = normalize(categoryName);
    if (normalizedName !== category.normalizedName) {
      const clash = await categoryRepository.findActiveByNormalizedName(normalizedName);
      if (clash && clash.id !== id) {
        throw ApiError.conflict('A category with this name already exists');
      }
    }

    return categoryRepository.update(id, { categoryName: categoryName.trim(), normalizedName });
  },

  async remove(id, userId) {
    const category = await findActiveOrThrow(id);
    if (category.createdBy !== userId) {
      throw ApiError.forbidden('You can only delete categories you created');
    }

    const activeProducts = await categoryRepository.countActiveProducts(id);
    if (activeProducts > 0) {
      throw ApiError.conflict(
        `Cannot delete category with ${activeProducts} active product(s). Remove them first.`
      );
    }

    await categoryRepository.softDelete(id);
  },
};

module.exports = categoryService;
