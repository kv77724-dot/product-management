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

// Required CSV headers per the spec.
const REQUIRED_HEADERS = ['productName', 'price', 'imageUrl', 'categoryName'];

// Helpers — CSV fields arrive as strings; trim, then validate.
const trimmed = (v) => String(v ?? '').trim();

/**
 * Validates one parsed CSV row. `z.object` reports issues from EVERY field in a
 * single pass, so a row with several problems yields several messages — matching
 * the "return all errors per row" behaviour. Output is the coerced/normalized
 * row (productName/categoryName trimmed, price as a number, imageUrl '' or URL).
 */
const csvRowSchema = z.object({
  productName: z.preprocess(trimmed, z.string().min(1, 'productName is required')),
  categoryName: z.preprocess(trimmed, z.string().min(1, 'categoryName is required')),
  price: z.preprocess(
    (v) => {
      const s = trimmed(v);
      if (s === '') return undefined; // empty -> "required"
      const n = Number(s);
      return Number.isNaN(n) ? s : n; // non-numeric -> keep string -> "must be a number"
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
