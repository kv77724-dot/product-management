'use strict';

const prisma = require('../../config/prisma');

const authRepository = {
  findByEmail(email) {
    return prisma.user.findFirst({ where: { email, deletedAt: null } });
  },

  createUser({ email, passwordHash }) {
    return prisma.user.create({ data: { email, passwordHash } });
  },
};

module.exports = authRepository;
