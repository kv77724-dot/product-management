'use strict';

const { Pool } = require('pg');
const env = require('./env');
const logger = require('./logger');

/**
 * Raw pg connection pool — used ONLY by the report module for true,
 * cursor-based CSV streaming via pg-query-stream. Prisma buffers entire
 * result sets in memory, so for large exports we drop to the driver.
 */
const pool = new Pool({
  connectionString: env.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30000,
});

pool.on('error', (err) => {
  logger.error({ err }, 'Unexpected error on idle pg client');
});

module.exports = pool;
