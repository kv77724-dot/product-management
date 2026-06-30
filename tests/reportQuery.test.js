'use strict';

// pgPool connects lazily, so importing the repository is safe without a DB.
const { buildProductQuery } = require('../src/modules/report/report.repository');

describe('report SQL builder (Option A streaming source)', () => {
  test('base query only excludes soft-deleted rows and applies a LIMIT', () => {
    const { sql, params } = buildProductQuery({});
    expect(sql).toContain('p.deleted_at IS NULL');
    expect(sql).toContain('LIMIT');
    // Only the limit param is present.
    expect(params).toHaveLength(1);
  });

  test('applies filters as positional parameters (no string interpolation)', () => {
    const { sql, params } = buildProductQuery({
      categoryId: '11111111-1111-1111-1111-111111111111',
      minPrice: 10,
      maxPrice: 100,
    });
    expect(sql).toContain('p.category_id = $1');
    expect(sql).toContain('p.price >= $2');
    expect(sql).toContain('p.price <= $3');
    // categoryId, minPrice, maxPrice, limit
    expect(params).toHaveLength(4);
    expect(params.slice(0, 3)).toEqual(['11111111-1111-1111-1111-111111111111', 10, 100]);
  });

  test('caps user-supplied limit at REPORT_MAX_ROWS', () => {
    const { params } = buildProductQuery({ limit: 10 ** 9 });
    expect(params[params.length - 1]).toBeLessThanOrEqual(100000);
  });
});
