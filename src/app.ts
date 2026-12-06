import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { config } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { requestLogger } from './middleware/request-logger.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';

const API_BASE_URL = `${config.BASE_URL}/${config.API_VERSION}`;

const CORS_OPTIONS: cors.CorsOptions = {
  origin: config.CORS_ORIGIN,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token', 'Idempotency-Key'],
  credentials: true,
};

export const app = express();

app.disable('x-powered-by');

app.use(requestLogger);
app.use(helmet());
app.use(cors(CORS_OPTIONS));
app.use(express.json({ limit: '10kb' }));

app.use(`${API_BASE_URL}/health`, healthRouter);
app.use(`${API_BASE_URL}/auth`, authRouter);

// Order matters: unmatched routes become 404s, then all errors are normalized.
app.use(notFoundHandler);
app.use(errorHandler);
