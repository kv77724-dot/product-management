'use strict';

const { z } = require('zod');

// Filters for the streamed product report. All optional.
const productReportSchema = {
  query: z
    .object({
      categoryId: z.string().uuid().optional(),
      productId: z.string().uuid().optional(),
      from: z.coerce.date().optional(), // created_at >= from
      to: z.coerce.date().optional(), // created_at <= to
      minPrice: z.coerce.number().min(0).optional(),
      maxPrice: z.coerce.number().min(0).optional(),
      // Cap the export size to keep it manageable (spec: pagination/limit).
      limit: z.coerce.number().int().min(1).optional(),
    })
    .strip()
    .refine((q) => !(q.from && q.to) || q.from <= q.to, {
      message: '`from` must be on or before `to`',
      path: ['from'],
    }),
};

module.exports = { productReportSchema };
