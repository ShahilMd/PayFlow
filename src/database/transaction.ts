import type { PoolClient } from 'pg';

import { logger } from '../config/logger.js';
import { pool } from './pool.js';

export type IsolationLevel = 'READ COMMITTED' | 'REPEATABLE READ' | 'SERIALIZABLE';

export interface TransactionOptions {
  isolationLevel?: IsolationLevel;
  readOnly?: boolean;
  maxRetries?: number;
}

const DEFAULT_ISOLATION_LEVEL: IsolationLevel = 'READ COMMITTED';
const MAX_ALLOWED_RETRIES = 5;

/** 40001 = serialization_failure, 40P01 = deadlock_detected. */
const RETRYABLE_POSTGRES_CODES = new Set(['40001', '40P01']);

const BASE_RETRY_DELAY_MS = 20;
const MAX_RETRY_DELAY_MS = 500;
const RETRY_JITTER_MS = 30;

function validateOptions({ isolationLevel, maxRetries }: TransactionOptions): void {
  const validIsolationLevels = new Set<IsolationLevel>([
    'READ COMMITTED',
    'REPEATABLE READ',
    'SERIALIZABLE',
  ]);

  if (isolationLevel && !validIsolationLevels.has(isolationLevel)) {
    throw new Error(`Invalid transaction isolation level: ${isolationLevel}`);
  }

  const retries = maxRetries ?? 0;

  if (!Number.isInteger(retries) || retries < 0 || retries > MAX_ALLOWED_RETRIES) {
    throw new Error(`maxRetries must be an integer between 0 and ${MAX_ALLOWED_RETRIES}`);
  }
}

function isRetryableError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }

  const { code } = error as { code?: unknown };

  return typeof code === 'string' && RETRYABLE_POSTGRES_CODES.has(code);
}

function calculateRetryDelay(attempt: number): number {
  const exponentialDelay = Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * 2 ** attempt);

  return exponentialDelay + Math.random() * RETRY_JITTER_MS;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function rollback(client: PoolClient): Promise<boolean> {
  try {
    await client.query('ROLLBACK');
    return true;
  } catch (error) {
    logger.error({ err: error }, 'Transaction rollback failed; destroying database client');
    return false;
  }
}

/**
 * Runs `work` inside a transaction and commits only if it resolves.
 * On failure the transaction is rolled back. Retryable PostgreSQL errors
 * (serialization failures and deadlocks) can be retried with exponential
 * backoff plus jitter when `maxRetries` is greater than zero.
 */
export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
  options: TransactionOptions = {},
): Promise<T> {
  validateOptions(options);

  const { isolationLevel = DEFAULT_ISOLATION_LEVEL, readOnly = false, maxRetries = 0 } = options;

  const accessMode = readOnly ? 'READ ONLY' : 'READ WRITE';

  for (let attempt = 0; ; attempt += 1) {
    const client = await pool.connect();
    let destroyClient = false;

    try {
      await client.query(`BEGIN ISOLATION LEVEL ${isolationLevel} ${accessMode}`);
      logger.debug({ isolationLevel, readOnly, attempt }, 'Transaction started');

      const result = await work(client);

      await client.query('COMMIT');
      logger.debug({ attempt: attempt + 1 }, 'Transaction committed');

      return result;
    } catch (error) {
      const rollbackSucceeded = await rollback(client);
      destroyClient = !rollbackSucceeded;

      const canRetry = rollbackSucceeded && attempt < maxRetries && isRetryableError(error);

      if (!canRetry) {
        throw error;
      }

      const delayMs = calculateRetryDelay(attempt + 1);

      logger.warn(
        { attempt: attempt + 1, maxRetries, delayMs: Math.round(delayMs), err: error },
        'Retryable transaction failure; retrying',
      );

      await sleep(delayMs);
    } finally {
      client.release(destroyClient);
    }
  }
}
