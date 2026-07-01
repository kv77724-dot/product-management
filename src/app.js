'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const pinoHttp = require('pino-http');
const swaggerUi = require('swagger-ui-express');

const logger = require('./config/logger');
const swaggerSpec = require('./config/swagger');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middlewares/error.middleware');

function createApp() {
  const app = express();

  // ---- Middleware pipeline (order matters) ----
  app.use(helmet());
  app.use(cors());
  app.use(pinoHttp({ logger, autoLogging: !logger.silent }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  // Rate limiting is applied per route group in ./routes (per-IP on /auth,
  // per-user on the authenticated groups), not globally.

  // ---- Health ----
  app.get('/health', (_req, res) => res.json({ success: true, status: 'ok' }));

  // ---- API docs ----
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get('/docs.json', (_req, res) => res.json(swaggerSpec));

  // ---- Routes ----
  app.use('/api', routes);

  // ---- 404 + error handling (last) ----
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
