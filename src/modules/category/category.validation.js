'use strict';

const { z } = require('zod');

const idParam = { params: z.object({ id: z.string().uuid('Invalid category id') }) };

const createSchema = {
  body: z
    .object({
      categoryName: z.string().trim().min(1, 'categoryName is required').max(120),
    })
    .strict(),
};

const updateSchema = {
  params: idParam.params,
  body: z
    .object({
      categoryName: z.string().trim().min(1).max(120),
    })
    .strict(),
};

const listSchema = {
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      search: z.string().trim().optional(),
      sortBy: z.enum(['createdAt', 'categoryName']).default('createdAt'),
      sortOrder: z.enum(['asc', 'desc']).default('desc'),
    })
    .strip(),
};

module.exports = { idParam, createSchema, updateSchema, listSchema };
