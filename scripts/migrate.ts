
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import pool from '../src/infrastructure/database/pool.js';
import logger from '../src/infrastructure/config/logger.js';

interface Migration {
  name: string;
  sql: string;
  checksum: string;
}

interface AppliedMigration {
  migration_name: string;
  checksum: string;
}

const MIGRATIONS_DIR = fileURLToPath(
  new URL('../migrations/', import.meta.url),
);

const calculateChecksum = (content: string): string => {
  return createHash('sha256')
    .update(content)
    .digest('hex');
};

const loadMigrations = async (): Promise<Migration[]> => {
  const files = await readdir(MIGRATIONS_DIR);

  const migrationFiles = files
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const migrations: Migration[] = [];

  for (const file of migrationFiles) {
    const filePath = resolve(MIGRATIONS_DIR, file);
    const sql = await readFile(filePath, 'utf-8');

    migrations.push({
      name: file,
      sql,
      checksum: calculateChecksum(sql),
    });
  }

  return migrations;
};

const createMigrationTable = async (): Promise<void> => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id BIGSERIAL PRIMARY KEY,
      migration_name VARCHAR(255) NOT NULL UNIQUE,
      checksum VARCHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
};

const getAppliedMigrations = async (): Promise<
  Map<string, string>
> => {
  const result = await pool.query<AppliedMigration>(`
    SELECT migration_name, checksum
    FROM schema_migrations
  `);

  return new Map(
    result.rows.map((row) => [
      row.migration_name,
      row.checksum,
    ]),
  );
};


const runMigration = async (
  migration: Migration,
): Promise<void> => {
  const client = await pool.connect();
  let destroyClient = false;

  try {
    await client.query('BEGIN');

    const existing = await client.query<AppliedMigration>(
      `
        SELECT migration_name, checksum
        FROM schema_migrations
        WHERE migration_name = $1
      `,
      [migration.name],
    );

    if (existing.rows.length > 0) {
      const applied = existing.rows[0];

      if (applied.checksum !== migration.checksum) {
        throw new Error(
          `Migration checksum mismatch: ${migration.name}`,
        );
      }

      await client.query('COMMIT');

      logger.info(
        { migration: migration.name },
        'Migration already applied',
      );

      return;
    }

    await client.query(migration.sql);

    await client.query(
      `
        INSERT INTO schema_migrations (
          migration_name,
          checksum
        )
        VALUES ($1, $2)
      `,
      [migration.name, migration.checksum],
    );

    await client.query('COMMIT');

    logger.info(
      { migration: migration.name },
      'Migration applied successfully',
    );
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      destroyClient = true;

      logger.error(
        { err: rollbackError },
        'Migration rollback failed',
      );
    }

    throw error;
  } finally {
    client.release(destroyClient);
  }
};


const runMigrations = async (): Promise<void> => {
  try {
    await createMigrationTable();

    const migrations = await loadMigrations();
    const appliedMigrations = await getAppliedMigrations();

    for (const migration of migrations) {
      const appliedChecksum = appliedMigrations.get(
        migration.name,
      );

      if (appliedChecksum) {
        if (appliedChecksum !== migration.checksum) {
          throw new Error(
            `Migration checksum mismatch: ${migration.name}`,
          );
        }

        logger.info(
          { migration: migration.name },
          'Skipping already applied migration',
        );

        continue;
      }

      await runMigration(migration);
    }

    logger.info('All database migrations completed');
  } finally {
    await pool.end();
  }
};

runMigrations().catch((error: unknown) => {
  logger.error({ err: error }, 'Database migration failed');
  process.exitCode = 1;
});
