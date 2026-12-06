import { logger } from '../config/logger.js';
import { pool } from './pool.js';

/** Fails fast at startup if PostgreSQL is unreachable. */
export async function verifyDatabaseConnection(): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query('SELECT 1');
    logger.info('PostgreSQL connection verified');
  } catch (error) {
    logger.error({ err: error }, 'Failed to connect to PostgreSQL');
    throw error;
  } finally {
    client.release();
  }
}

/** Closes the pool so the process can exit cleanly during shutdown. */
export async function closeDatabasePool(): Promise<void> {
  await pool.end();
  logger.info('PostgreSQL pool closed');
}
