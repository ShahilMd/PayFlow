import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { logger } from '../src/config/logger.js';
import { pool } from '../src/database/index.js';

interface Migration {
  name: string;
  sql: string;
  checksum: string;
}

interface AppliedMigration {
  migration_name: string;
  checksum: string;
}

const MIGRATIONS_DIRECTORY = fileURLToPath(new URL('../migrations/', import.meta.url));
const MIGRATION_FILE_EXTENSION = '.sql';

function calculateChecksum(contents: string): string {
  return createHash('sha256').update(contents).digest('hex');
}

async function loadMigrations(): Promise<Migration[]> {
  const files = await readdir(MIGRATIONS_DIRECTORY);

  const migrationFiles = files.filter((file) => file.endsWith(MIGRATION_FILE_EXTENSION)).sort();

  const migrations: Migration[] = [];

  for (const file of migrationFiles) {
    const filePath = resolve(MIGRATIONS_DIRECTORY, file);
    const sql = await readFile(filePath, 'utf-8');

    migrations.push({
      name: file,
      sql,
      checksum: calculateChecksum(sql),
    });
  }

  return migrations;
}

async function createMigrationsTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id BIGSERIAL PRIMARY KEY,
      migration_name VARCHAR(255) NOT NULL UNIQUE,
      checksum VARCHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

async function getAppliedMigrations(): Promise<Map<string, string>> {
  const result = await pool.query<AppliedMigration>(`
    SELECT migration_name, checksum
    FROM schema_migrations
  `);

  return new Map(result.rows.map((row) => [row.migration_name, row.checksum]));
}

async function applyMigration(migration: Migration): Promise<void> {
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
        throw new Error(`Migration checksum mismatch: ${migration.name}`);
      }

      await client.query('COMMIT');
      logger.info({ migration: migration.name }, 'Migration already applied');
      return;
    }

    await client.query(migration.sql);

    await client.query(
      `
        INSERT INTO schema_migrations (migration_name, checksum)
        VALUES ($1, $2)
      `,
      [migration.name, migration.checksum],
    );

    await client.query('COMMIT');
    logger.info({ migration: migration.name }, 'Migration applied successfully');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      destroyClient = true;
      logger.error({ err: rollbackError }, 'Migration rollback failed');
    }

    throw error;
  } finally {
    client.release(destroyClient);
  }
}

async function runMigrations(): Promise<void> {
  try {
    await createMigrationsTable();

    const migrations = await loadMigrations();
    const appliedMigrations = await getAppliedMigrations();

    for (const migration of migrations) {
      const appliedChecksum = appliedMigrations.get(migration.name);

      if (appliedChecksum) {
        if (appliedChecksum !== migration.checksum) {
          throw new Error(`Migration checksum mismatch: ${migration.name}`);
        }

        logger.info({ migration: migration.name }, 'Skipping already applied migration');
        continue;
      }

      await applyMigration(migration);
    }

    logger.info('All database migrations completed');
  } finally {
    await pool.end();
  }
}

runMigrations().catch((error: unknown) => {
  logger.error({ err: error }, 'Database migration failed');
  process.exitCode = 1;
});
