'use strict';

// Avoid loading the Prisma-backed repository (no DB / generate needed for this unit test).
jest.mock('../src/modules/bulkUpload/bulkUpload.repository', () => ({}));

const { validateRow } = require('../src/modules/bulkUpload/bulkUpload.processor');

describe('bulk upload row validation', () => {
  test('accepts a well-formed row', () => {
    const res = validateRow({
      productName: ' Widget ',
      price: '19.99',
      imageUrl: 'https://cdn.example.com/w.png',
      categoryName: ' Tools ',
    });
    expect(res.ok).toBe(true);
    expect(res.reasons).toEqual([]);
    expect(res.value).toMatchObject({
      productName: 'Widget',
      price: 19.99,
      categoryName: 'Tools',
      normalizedCategory: 'tools',
    });
  });

  test('allows empty imageUrl', () => {
    const res = validateRow({ productName: 'X', price: '5', imageUrl: '', categoryName: 'C' });
    expect(res.ok).toBe(true);
    expect(res.value.imageUrl).toBeNull();
  });

  test('allows price = 0 (free product), rejects negatives', () => {
    expect(validateRow({ productName: 'Freebie', price: '0', categoryName: 'C' }).ok).toBe(true);

    const neg = validateRow({ productName: 'X', price: '-1', categoryName: 'C' });
    expect(neg.ok).toBe(false);
    expect(neg.reasons).toEqual(['price must be 0 or greater']);
  });

  test('returns ALL problems for a row, not just the first', () => {
    const res = validateRow({ productName: '', price: 'abc', imageUrl: 'ftp://x', categoryName: '' });
    expect(res.ok).toBe(false);
    expect(Array.isArray(res.reasons)).toBe(true);
    expect(res.reasons).toHaveLength(4); // productName, categoryName, price, imageUrl
    expect(res.reasons.join(' | ')).toMatch(/productName/);
    expect(res.reasons.join(' | ')).toMatch(/categoryName/);
    expect(res.reasons.join(' | ')).toMatch(/price/);
    expect(res.reasons.join(' | ')).toMatch(/imageUrl/);
  });

  test.each([
    [{ productName: '', price: '5', categoryName: 'C' }, /productName/],
    [{ productName: 'X', price: '5', categoryName: '' }, /categoryName/],
    [{ productName: 'X', price: 'abc', categoryName: 'C' }, /price/],
    [{ productName: 'X', price: '5', imageUrl: 'ftp://x', categoryName: 'C' }, /imageUrl/],
  ])('rejects invalid row %# with a reasons array', (row, reason) => {
    const res = validateRow(row);
    expect(res.ok).toBe(false);
    expect(res.reasons.some((r) => reason.test(r))).toBe(true);
  });
});
