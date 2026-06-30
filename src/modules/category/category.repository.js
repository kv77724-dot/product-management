'use strict';

const prisma = require('../../config/prisma');

const categoryRepository = {
  findActiveByNormalizedName(normalizedName) {
    return prisma.category.findFirst({ where: { normalizedName, deletedAt: null } });
  },

  findActiveById(id) {
    return prisma.category.findFirst({ where: { id, deletedAt: null } });
  },

  // Any state, including soft-deleted — used to tell "not found" apart from
  // "already deleted".
  findById(id) {
    return prisma.category.findUnique({ where: { id } });
  },

  create(data) {
    return prisma.category.create({ data });
  },

  update(id, data) {
    return prisma.category.update({ where: { id }, data });
  },

  softDelete(id) {
    return prisma.category.update({ where: { id }, data: { deletedAt: new Date() } });
  },

  async list({ where, skip, take, orderBy }) {
    const [items, total] = await Promise.all([
      prisma.category.findMany({ where, skip, take, orderBy }),
      prisma.category.count({ where }),
    ]);
    return { items, total };
  },

  // Used by bulk upload / products to count active products in a category.
  countActiveProducts(categoryId) {
    return prisma.product.count({ where: { categoryId, deletedAt: null } });
  },
};

module.exports = categoryRepository;
