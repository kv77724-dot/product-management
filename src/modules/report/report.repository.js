'use strict';

const QueryStream = require('pg-query-stream');
const pool = require('../../config/pgPool');
const env = require('../../config/env');

/**
 * Builds a parameterized SQL query + params array from report filters.
 * Only non-deleted products are exported, joined to their category.
 */
function buildProductQuery(filters) {
  const where = ['p.deleted_at IS NULL'];
  const params = [];

  const add = (clause, value) => {
    params.push(value);
    where.push(clause.replace('$?', `$${params.length}`));
  };

  if (filters.categoryId) add('p.category_id = $?', filters.categoryId);
  if (filters.productId) add('p.product_id = $?', filters.productId);
  if (filters.from) add('p.created_at >= $?', filters.from);
  if (filters.to) add('p.created_at <= $?', filters.to);
  if (filters.minPrice !== undefined) add('p.price >= $?', filters.minPrice);
  if (filters.maxPrice !== undefined) add('p.price <= $?', filters.maxPrice);

  // Cap rows to keep exports manageable (spec). Honor user limit but never exceed max.
  const limit = Math.min(filters.limit || env.report.maxRows, env.report.maxRows);
  params.push(limit);
  const limitClause = `$${params.length}`;

  const sql = `
    SELECT
      p.product_id   AS "productId",
      p.product_name AS "productName",
      p.price        AS "price",
      p.image_url    AS "imageUrl",
      c.category_name AS "categoryName",
      p.created_at   AS "createdAt"
    FROM products p
    JOIN categories c ON c.category_id = p.category_id
    WHERE ${where.join(' AND ')}
    ORDER BY p.created_at ASC, p.product_id ASC
    LIMIT ${limitClause}
  `;

  return { sql, params };
}

/**
 * Acquires a pooled client and opens a server-side cursor stream for the report.
 * The CALLER MUST release the client (recommended: in a stream `pipeline` callback).
 * Returns { client, stream }.
 */
async function openProductCursor(filters) {
  const { sql, params } = buildProductQuery(filters);
  const client = await pool.connect();
  const stream = client.query(
    new QueryStream(sql, params, { batchSize: env.report.cursorBatchSize })
  );
  return { client, stream };
}

module.exports = { buildProductQuery, openProductCursor };
