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

  test.each([
    [{ productName: '', price: '5', categoryName: 'C' }, /productName/],
    [{ productName: 'X', price: '5', categoryName: '' }, /categoryName/],
    [{ productName: 'X', price: 'abc', categoryName: 'C' }, /price/],
    [{ productName: 'X', price: '-1', categoryName: 'C' }, /price/],
    [{ productName: 'X', price: '5', imageUrl: 'ftp://x', categoryName: 'C' }, /imageUrl/],
  ])('rejects invalid row %#', (row, reason) => {
    const res = validateRow(row);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(reason);
  });
});
