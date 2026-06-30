'use strict';

jest.mock('../src/modules/auth/auth.repository', () => ({
  findByEmail: jest.fn(),
  createUser: jest.fn(),
}));
jest.mock('../src/utils/password', () => ({
  hashPassword: jest.fn(async (p) => `hashed:${p}`),
  comparePassword: jest.fn(async (p, h) => h === `hashed:${p}`),
}));
jest.mock('../src/utils/jwt', () => ({
  signAccessToken: jest.fn(() => 'fake.jwt.token'),
}));

const authRepository = require('../src/modules/auth/auth.repository');
const authService = require('../src/modules/auth/auth.service');

describe('authService', () => {
  describe('signup', () => {
    test('creates a user and returns a token', async () => {
      authRepository.findByEmail.mockResolvedValue(null);
      authRepository.createUser.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        createdAt: new Date(),
      });

      const res = await authService.signup({ email: 'a@b.com', password: 'password123' });
      expect(res.accessToken).toBe('fake.jwt.token');
      expect(res.user).toMatchObject({ id: 'u1', email: 'a@b.com' });
      expect(authRepository.createUser).toHaveBeenCalledWith({
        email: 'a@b.com',
        passwordHash: 'hashed:password123',
      });
    });

    test('rejects duplicate email with 409', async () => {
      authRepository.findByEmail.mockResolvedValue({ id: 'u1' });
      await expect(
        authService.signup({ email: 'a@b.com', password: 'password123' })
      ).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe('login', () => {
    test('returns token for valid credentials', async () => {
      authRepository.findByEmail.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        passwordHash: 'hashed:password123',
      });
      const res = await authService.login({ email: 'a@b.com', password: 'password123' });
      expect(res.accessToken).toBe('fake.jwt.token');
    });

    test('rejects unknown email with 401', async () => {
      authRepository.findByEmail.mockResolvedValue(null);
      await expect(
        authService.login({ email: 'x@y.com', password: 'whatever1' })
      ).rejects.toMatchObject({ statusCode: 401 });
    });

    test('rejects wrong password with 401', async () => {
      authRepository.findByEmail.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        passwordHash: 'hashed:correct-password',
      });
      await expect(
        authService.login({ email: 'a@b.com', password: 'wrong-password' })
      ).rejects.toMatchObject({ statusCode: 401 });
    });
  });
});
