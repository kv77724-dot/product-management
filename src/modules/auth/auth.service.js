'use strict';

const authRepository = require('./auth.repository');
const ApiError = require('../../utils/ApiError');
const { hashPassword, comparePassword } = require('../../utils/password');
const { signAccessToken } = require('../../utils/jwt');

function toPublicUser(user) {
  return { id: user.id, email: user.email, createdAt: user.createdAt };
}

const authService = {
  async signup({ email, password }) {
    const existing = await authRepository.findByEmail(email);
    if (existing) {
      throw ApiError.conflict('An account with this email already exists');
    }
    const passwordHash = await hashPassword(password);
    const user = await authRepository.createUser({ email, passwordHash });
    const accessToken = signAccessToken({ sub: user.id, email: user.email });
    return { user: toPublicUser(user), accessToken };
  },

  async login({ email, password }) {
    const user = await authRepository.findByEmail(email);
    // Same error for unknown email and wrong password (no user enumeration).
    if (!user) throw ApiError.unauthorized('Invalid email or password');

    const ok = await comparePassword(password, user.passwordHash);
    if (!ok) throw ApiError.unauthorized('Invalid email or password');

    const accessToken = signAccessToken({ sub: user.id, email: user.email });
    return { user: toPublicUser(user), accessToken };
  },
};

module.exports = authService;
