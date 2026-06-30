'use strict';

const { PrismaClient } = require('@prisma/client');
const env = require('./env');

// Single shared Prisma client across the app (avoids connection exhaustion).
const prisma = new PrismaClient({
  log: env.isProd ? ['warn', 'error'] : ['warn', 'error'],
});

module.exports = prisma;
