'use strict';

const { z } = require('zod');

const idParam = { params: z.object({ id: z.string().uuid('Invalid upload id') }) };

const listFailedSchema = {
  params: idParam.params,
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(200).default(50),
    })
    .strip(),
};

const REQUIRED_HEADERS = ['productName', 'price', 'imageUrl', 'categoryName'];

const trimmed = (v) => String(v ?? '').trim();

const csvRowSchema = z.object({
  productName: z.preprocess(trimmed, z.string().min(1, 'productName is required')),
  categoryName: z.preprocess(trimmed, z.string().min(1, 'categoryName is required')),
  price: z.preprocess(
    (v) => {
      const s = trimmed(v);
      if (s === '') return undefined;
      const n = Number(s);
      return Number.isNaN(n) ? s : n;
    },
    z
      .number({
        required_error: 'price is required',
        invalid_type_error: 'price must be a number',
      })
      .nonnegative('price must be 0 or greater')
  ),
  imageUrl: z.preprocess(
    trimmed,
    z
      .string()
      .refine((s) => s === '' || /^https?:\/\//i.test(s), 'imageUrl must be a valid http(s) URL')
  ),
});

module.exports = { idParam, listFailedSchema, REQUIRED_HEADERS, csvRowSchema };
