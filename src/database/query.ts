import type { QueryResult, QueryResultRow } from 'pg';

import { logger } from '../config/logger.js';
import { pool } from './pool.js';

/**
 * Thin wrapper around `pool.query` that logs failures before re-throwing.
 * Use `withTransaction` when multiple statements must succeed or fail together.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<QueryResult<T>> {
  try {
    return await pool.query<T>(text, values as never[]);
  } catch (error) {
    logger.error({ err: error }, 'Database query execution failed');
    throw error;
  }
}
