
import type {
  QueryResult,
  QueryResultRow,
} from "pg";

import pool from "./pool.js";
import logger from "../config/logger.js";

export const query = async <T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = []
): Promise<QueryResult<T>> => {
  try {
    const result = await pool.query<T>(text, values as never[]);
    return result;
  } catch (error) {
    logger.error(
      { err: error },
      "Database query execution failed"
    );

    throw error;
  }
};
