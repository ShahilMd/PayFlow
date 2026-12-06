
import type { PoolClient } from "pg";
import pool from "./pool.js";
import logger from "../config/logger.js";

export type IsolationLevel =
  | "READ COMMITTED"
  | "REPEATABLE READ"
  | "SERIALIZABLE";

export interface TransactionOptions {
  isolationLevel?: IsolationLevel;
  readOnly?: boolean;
  maxRetries?: number;
}

const VALID_ISOLATION_LEVELS: IsolationLevel[] = [
  "READ COMMITTED",
  "REPEATABLE READ",
  "SERIALIZABLE",
];

const RETRYABLE_PG_CODES = new Set(["40001", "40P01"]);

const isRetryableError = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }

  const code = (error as { code?: unknown }).code;

  return typeof code === "string" && RETRYABLE_PG_CODES.has(code);
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const validateOptions = (options: TransactionOptions): void => {
  if (!VALID_ISOLATION_LEVELS.includes(options.isolationLevel ?? "READ COMMITTED")) {
    throw new Error("Invalid transaction isolation level");
  }

  const retries = options.maxRetries ?? 0;

  if (!Number.isInteger(retries) || retries < 0 || retries > 5) {
    throw new Error("maxRetries must be an integer between 0 and 5");
  }
};

export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
  options: TransactionOptions = {}
): Promise<T> {
  validateOptions(options);

  const {
    isolationLevel = "READ COMMITTED",
    readOnly = false,
    maxRetries = 0,
  } = options;

  let attempt = 0;

  while (true) {
    const client = await pool.connect();

    logger.debug(
        { isolationLevel, readOnly, attempt },
        "Starting database transaction"
    );
    let destroyClient = false;

    try {
      const accessMode = readOnly ? "READ ONLY" : "READ WRITE";

      await client.query(
        `BEGIN ISOLATION LEVEL ${isolationLevel} ${accessMode}`
      );

      const result = await work(client);

      await client.query("COMMIT");
      logger.info({ attempt: attempt + 1 }, "Transaction completed successfully");

      return result;
    } catch (error) {
      let rollbackSucceeded = false;

      try {
        await client.query("ROLLBACK");
        rollbackSucceeded = true;
      } catch (rollbackError) {
        destroyClient = true;

        logger.error(
          { err: rollbackError },
          "Transaction rollback failed; destroying database client"
        );
      }

      const shouldRetry =
        rollbackSucceeded &&
        attempt < maxRetries &&
        isRetryableError(error);

      if (shouldRetry) {
        attempt += 1;

        const backoffMs =
          Math.min(500, 20 * 2 ** attempt) + Math.random() * 30;

        logger.warn(
          {
            attempt,
            maxRetries,
            backoffMs: Math.round(backoffMs),
            err: error,
          },
          "Retryable transaction failure; retrying"
        );

        await sleep(backoffMs);
        continue;
      }

      throw error;
    } finally {
      client.release(destroyClient);
    }
  }
}
