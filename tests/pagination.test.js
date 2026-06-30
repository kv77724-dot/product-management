'use strict';

const { getPaginationParams, buildMeta } = require('../src/utils/pagination');

describe('pagination util', () => {
  test('computes skip/take from page/limit', () => {
    expect(getPaginationParams({ page: 3, limit: 10 })).toMatchObject({
      skip: 20,
      take: 10,
      page: 3,
      limit: 10,
    });
  });

  test('applies safe defaults and bounds', () => {
    expect(getPaginationParams({})).toMatchObject({ skip: 0, take: 20, page: 1 });
    expect(getPaginationParams({ page: 0, limit: 0 }).page).toBe(1);
    expect(getPaginationParams({ limit: 9999 }).take).toBe(100); // capped
  });

  test('buildMeta reports page navigation flags', () => {
    const meta = buildMeta({ page: 2, limit: 10, total: 35 });
    expect(meta).toMatchObject({ totalPages: 4, hasNextPage: true, hasPrevPage: true });

    const last = buildMeta({ page: 4, limit: 10, total: 35 });
    expect(last.hasNextPage).toBe(false);
  });
});
