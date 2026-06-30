'use strict';

const createApp = require('./app');
const env = require('./config/env');
const logger = require('./config/logger');
const prisma = require('./config/prisma');
const pool = require('./config/pgPool');

const app = createApp();
const server = app.listen(env.port, () => {
  logger.info(`🚀 Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
  logger.info(`📚 API docs at http://localhost:${env.port}/docs`);
});

// Graceful shutdown — drain connections cleanly.
async function shutdown(signal) {
  logger.info(`${signal} received, shutting down...`);
  server.close(async () => {
    await Promise.allSettled([prisma.$disconnect(), pool.end()]);
    logger.info('Closed DB connections. Bye.');
    process.exit(0);
  });
  // Force-exit if it hangs.
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.error({ reason }, 'Unhandled rejection'));

module.exports = server;
