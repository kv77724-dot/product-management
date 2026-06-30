'use strict';

const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');

/**
 * Validates and coerces req.body / req.query / req.params against a Zod schema.
 * Pass a schema like: { body: zBody, query: zQuery, params: zParams }.
 * Parsed (coerced) values are written back so controllers get typed data.
 */
function validate(schemas) {
  return (req, _res, next) => {
    try {
      for (const key of ['body', 'query', 'params']) {
        if (schemas[key]) {
          req[key] = schemas[key].parse(req[key]);
        }
      }
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.errors.map((e) => ({
          field: e.path.join('.') || '(root)',
          message: e.message,
        }));
        return next(ApiError.badRequest('Validation failed', details));
      }
      return next(err);
    }
  };
}

module.exports = validate;
