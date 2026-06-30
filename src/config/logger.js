'use strict';

const pino = require('pino');
const env = require('./env');

const logger = pino({
  level: env.isTest ? 'silent' : process.env.LOG_LEVEL || 'info',
  base: undefined, // drop pid/hostname noise
  timestamp: pino.stdTimeFunctions.isoTime,
  transport: env.isProd
    ? undefined
    : {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:standard', ignore: 'hostname,pid' },
      },
});

module.exports = logger;
