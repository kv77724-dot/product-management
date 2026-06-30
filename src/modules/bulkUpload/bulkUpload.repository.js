'use strict';

const prisma = require('../../config/prisma');

const bulkUploadRepository = {
  create(data) {
    return prisma.bulkUpload.create({ data });
  },

  findById(id) {
    return prisma.bulkUpload.findUnique({ where: { id } });
  },

  update(id, data) {
    return prisma.bulkUpload.update({ where: { id }, data });
  },

  // Atomically bump progress counters during batch processing.
  incrementCounters(id, { processed = 0, success = 0, failed = 0 }) {
    return prisma.bulkUpload.update({
      where: { id },
      data: {
        processedRows: { increment: processed },
        successRows: { increment: success },
        failedRows: { increment: failed },
      },
    });
  },

  createManyProducts(rows) {
    return prisma.product.createMany({ data: rows, skipDuplicates: false });
  },

  createManyFailedItems(items) {
    if (items.length === 0) return Promise.resolve({ count: 0 });
    return prisma.bulkUploadFailedItem.createMany({ data: items });
  },

  async listFailedItems(uploadId, { skip, take }) {
    const [items, total] = await Promise.all([
      prisma.bulkUploadFailedItem.findMany({
        where: { uploadId },
        skip,
        take,
        orderBy: { rowNumber: 'asc' },
      }),
      prisma.bulkUploadFailedItem.count({ where: { uploadId } }),
    ]);
    return { items, total };
  },

  // Resolve categoryName -> id for the user's active categories (used per batch).
  findActiveCategoriesByNames(normalizedNames) {
    return prisma.category.findMany({
      where: { normalizedName: { in: normalizedNames }, deletedAt: null },
      select: { id: true, normalizedName: true },
    });
  },
};

module.exports = bulkUploadRepository;
