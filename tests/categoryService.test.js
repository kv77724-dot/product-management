'use strict';

jest.mock('../src/modules/category/category.repository', () => ({
  findActiveByNormalizedName: jest.fn(),
  findActiveById: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
  list: jest.fn(),
  countActiveProducts: jest.fn(),
}));

const categoryRepository = require('../src/modules/category/category.repository');
const categoryService = require('../src/modules/category/category.service');

const OWNER = 'user-1';
const OTHER = 'user-2';

describe('categoryService', () => {
  describe('create', () => {
    test('normalizes name and rejects active duplicates', async () => {
      categoryRepository.findActiveByNormalizedName.mockResolvedValue({ id: 'c1' });
      await expect(categoryService.create({ categoryName: ' Tools ' }, OWNER)).rejects.toMatchObject(
        { statusCode: 409 }
      );
      expect(categoryRepository.findActiveByNormalizedName).toHaveBeenCalledWith('tools');
    });

    test('persists trimmed name + normalized name + owner', async () => {
      categoryRepository.findActiveByNormalizedName.mockResolvedValue(null);
      categoryRepository.create.mockResolvedValue({ id: 'c1' });
      await categoryService.create({ categoryName: ' Power Tools ' }, OWNER);
      expect(categoryRepository.create).toHaveBeenCalledWith({
        categoryName: 'Power Tools',
        normalizedName: 'power tools',
        createdBy: OWNER,
      });
    });
  });

  describe('update', () => {
    test('blocks non-owner with 403', async () => {
      categoryRepository.findById.mockResolvedValue({ id: 'c1', createdBy: OWNER });
      await expect(
        categoryService.update('c1', { categoryName: 'New' }, OTHER)
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('404 when never existed', async () => {
      categoryRepository.findById.mockResolvedValue(null);
      await expect(
        categoryService.update('cX', { categoryName: 'New' }, OWNER)
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    test('410 when already deleted', async () => {
      categoryRepository.findById.mockResolvedValue({
        id: 'c1',
        createdBy: OWNER,
        deletedAt: new Date(),
      });
      await expect(
        categoryService.update('c1', { categoryName: 'New' }, OWNER)
      ).rejects.toMatchObject({ statusCode: 410 });
    });
  });

  describe('remove', () => {
    test('refuses to delete category with active products', async () => {
      categoryRepository.findById.mockResolvedValue({ id: 'c1', createdBy: OWNER });
      categoryRepository.countActiveProducts.mockResolvedValue(3);
      await expect(categoryService.remove('c1', OWNER)).rejects.toMatchObject({ statusCode: 409 });
    });

    test('410 when already deleted', async () => {
      categoryRepository.findById.mockResolvedValue({
        id: 'c1',
        createdBy: OWNER,
        deletedAt: new Date(),
      });
      await expect(categoryService.remove('c1', OWNER)).rejects.toMatchObject({ statusCode: 410 });
    });

    test('soft-deletes when empty and owned', async () => {
      categoryRepository.findById.mockResolvedValue({ id: 'c1', createdBy: OWNER });
      categoryRepository.countActiveProducts.mockResolvedValue(0);
      categoryRepository.softDelete.mockResolvedValue({});
      await categoryService.remove('c1', OWNER);
      expect(categoryRepository.softDelete).toHaveBeenCalledWith('c1');
    });
  });
});
