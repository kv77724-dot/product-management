'use strict';

jest.mock('../src/modules/product/product.repository', () => ({
  findActiveById: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
  list: jest.fn(),
}));
jest.mock('../src/modules/category/category.repository', () => ({
  findActiveById: jest.fn(),
}));

const productRepository = require('../src/modules/product/product.repository');
const categoryRepository = require('../src/modules/category/category.repository');
const productService = require('../src/modules/product/product.service');

const OWNER = 'user-1';
const OTHER = 'user-2';
const CAT = '11111111-1111-1111-1111-111111111111';

describe('productService', () => {
  describe('create', () => {
    test('rejects when category does not exist', async () => {
      categoryRepository.findActiveById.mockResolvedValue(null);
      await expect(
        productService.create({ productName: 'P', price: 5, categoryId: CAT }, OWNER)
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test('creates product with owner and null imageUrl default', async () => {
      categoryRepository.findActiveById.mockResolvedValue({ id: CAT });
      productRepository.create.mockResolvedValue({ id: 'p1' });
      await productService.create({ productName: ' Phone ', price: 999.99, categoryId: CAT }, OWNER);
      expect(productRepository.create).toHaveBeenCalledWith({
        productName: 'Phone',
        price: 999.99,
        imageUrl: null,
        categoryId: CAT,
        createdBy: OWNER,
      });
    });
  });

  describe('update', () => {
    test('blocks non-owner with 403', async () => {
      productRepository.findById.mockResolvedValue({ id: 'p1', createdBy: OWNER });
      await expect(
        productService.update('p1', { productName: 'X' }, OTHER)
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('410 when already deleted', async () => {
      productRepository.findById.mockResolvedValue({
        id: 'p1',
        createdBy: OWNER,
        deletedAt: new Date(),
      });
      await expect(
        productService.update('p1', { productName: 'X' }, OWNER)
      ).rejects.toMatchObject({ statusCode: 410 });
    });

    test('validates new category when changed', async () => {
      productRepository.findById.mockResolvedValue({
        id: 'p1',
        createdBy: OWNER,
        categoryId: 'old',
      });
      categoryRepository.findActiveById.mockResolvedValue(null);
      await expect(
        productService.update('p1', { categoryId: CAT }, OWNER)
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('list', () => {
    test('builds price range + search filter and returns meta', async () => {
      productRepository.list.mockResolvedValue({ items: [{ id: 'p1' }], total: 1 });
      const res = await productService.list({
        page: 1,
        limit: 20,
        search: 'phone',
        minPrice: 10,
        maxPrice: 100,
        sortBy: 'price',
        sortOrder: 'asc',
      });
      const call = productRepository.list.mock.calls[0][0];
      expect(call.where).toMatchObject({
        deletedAt: null,
        productName: { contains: 'phone', mode: 'insensitive' },
        price: { gte: 10, lte: 100 },
      });
      expect(call.orderBy).toEqual({ price: 'asc' });
      expect(res.meta.total).toBe(1);
    });
  });

  describe('remove', () => {
    test('soft-deletes when owned', async () => {
      productRepository.findById.mockResolvedValue({ id: 'p1', createdBy: OWNER });
      productRepository.softDelete.mockResolvedValue({});
      await productService.remove('p1', OWNER);
      expect(productRepository.softDelete).toHaveBeenCalledWith('p1');
    });

    test('410 when already deleted', async () => {
      productRepository.findById.mockResolvedValue({
        id: 'p1',
        createdBy: OWNER,
        deletedAt: new Date(),
      });
      await expect(productService.remove('p1', OWNER)).rejects.toMatchObject({ statusCode: 410 });
    });
  });
});
