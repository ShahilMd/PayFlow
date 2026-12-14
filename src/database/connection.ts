import { logger } from '../config/logger.js';
import { pool } from './pool.js';

/** Fails fast at startup if PostgreSQL is unreachable. */

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function verifyDatabaseConnection(maxRetries = 4, baseDelay = 1000): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    let client;
    try {
      client = await pool.connect();
      await client.query('SELECT 1');
      logger.info('PostgreSQL connection verified');
      return;
    } catch (error) {
      const isLastAttempt = attempt == maxRetries;
      if (isLastAttempt) {
        logger.error(
          { err: error, attempt, maxRetries },
          'Failed to connect to PostgreSQL after max retries',
        );
      }

      const delay = baseDelay * Math.pow(2, attempt - 1);

      logger.warn(
        { err: error, attempt, maxRetries, nextRetryInMs: delay },
        'PostgreSQL connection attempt failed (Neon may be waking up), retrying...',
      );

      await sleep(delay);
    } finally {
      await client?.release();
    }
  }
}

/** Closes the pool so the process can exit cleanly during shutdown. */
export async function closeDatabasePool(): Promise<void> {
  await pool.end();
  logger.info('PostgreSQL pool closed');
}
