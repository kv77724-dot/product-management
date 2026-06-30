'use strict';

const { z } = require('zod');

const idParam = { params: z.object({ id: z.string().uuid('Invalid product id') }) };

const priceSchema = z.coerce
  .number({ invalid_type_error: 'price must be a number' })
  .nonnegative('price must be 0 or greater')
  .max(99999999.99);

const createSchema = {
  body: z
    .object({
      productName: z.string().trim().min(1, 'productName is required').max(200),
      price: priceSchema,
      categoryId: z.string().uuid('categoryId must be a valid uuid'),
      imageUrl: z.string().trim().url('imageUrl must be a valid URL').max(2048).optional(),
    })
    .strict(),
};

const updateSchema = {
  params: idParam.params,
  body: z
    .object({
      productName: z.string().trim().min(1).max(200).optional(),
      price: priceSchema.optional(),
      categoryId: z.string().uuid().optional(),
      imageUrl: z.string().trim().url().max(2048).nullable().optional(),
    })
    .strict()
    .refine((b) => Object.keys(b).length > 0, { message: 'At least one field is required' }),
};

const listSchema = {
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      search: z.string().trim().optional(),
      categoryId: z.string().uuid().optional(),
      minPrice: z.coerce.number().min(0).optional(),
      maxPrice: z.coerce.number().min(0).optional(),
      sortBy: z.enum(['createdAt', 'productName', 'price']).default('createdAt'),
      sortOrder: z.enum(['asc', 'desc']).default('desc'),
    })
    .strip(),
};

module.exports = { idParam, createSchema, updateSchema, listSchema };
