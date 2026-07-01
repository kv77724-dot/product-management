'use strict';

const { z } = require('zod');

const productReportSchema = {
  query: z
    .object({
      categoryId: z.string().uuid().optional(),
      productId: z.string().uuid().optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      minPrice: z.coerce.number().min(0).optional(),
      maxPrice: z.coerce.number().min(0).optional(),

      limit: z.coerce.number().int().min(1).optional(),
    })
    .strip()
    .refine((q) => !(q.from && q.to) || q.from <= q.to, {
      message: '`from` must be on or before `to`',
      path: ['from'],
    }),
};

module.exports = { productReportSchema };
