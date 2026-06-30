'use strict';

const prisma = require('../../config/prisma');

const productInclude = {
  category: { select: { id: true, categoryName: true } },
};

const productRepository = {
  findActiveById(id) {
    return prisma.product.findFirst({ where: { id, deletedAt: null }, include: productInclude });
  },

  // Any state, including soft-deleted — used to tell "not found" apart from
  // "already deleted".
  findById(id) {
    return prisma.product.findUnique({ where: { id }, include: productInclude });
  },

  create(data) {
    return prisma.product.create({ data, include: productInclude });
  },

  update(id, data) {
    return prisma.product.update({ where: { id }, data, include: productInclude });
  },

  softDelete(id) {
    return prisma.product.update({ where: { id }, data: { deletedAt: new Date() } });
  },

  async list({ where, skip, take, orderBy }) {
    const [items, total] = await Promise.all([
      prisma.product.findMany({ where, skip, take, orderBy, include: productInclude }),
      prisma.product.count({ where }),
    ]);
    return { items, total };
  },
};

module.exports = productRepository;
