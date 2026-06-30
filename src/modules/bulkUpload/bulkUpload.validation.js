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

module.exports = { idParam, listFailedSchema, REQUIRED_HEADERS };
