import pg from 'pg';

import { config, isTest } from '../config/env.js';
import { logger } from '../config/logger.js';

const MAX_POOL_CONNECTIONS = 10;
const CONNECTION_TIMEOUT_MS = 5_000;
const IDLE_TIMEOUT_MS = 30_000;
const QUERY_TIMEOUT_MS = 10_000;

export const pool = new pg.Pool({
  connectionString: isTest ? config.TEST_DATABASE_URL : config.DATABASE_URL,
  max: isTest ? 1 : MAX_POOL_CONNECTIONS,
  connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  idleTimeoutMillis: IDLE_TIMEOUT_MS,
  statement_timeout: QUERY_TIMEOUT_MS,
  query_timeout: QUERY_TIMEOUT_MS,
});

pool.on('error', (error) => {
  logger.error({ err: error }, 'Unexpected error on idle PostgreSQL client');
});
