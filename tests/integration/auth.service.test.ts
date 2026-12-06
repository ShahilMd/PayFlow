import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import pool from '../../infrastructure/database/pool.js';
import { registerUser } from './auth.service.js';

const TEST_EMAIL_PREFIX = 'rollback-test-';

before(async () => {
  // Remove leftovers from an earlier interrupted test run.
  await pool.query(
    `
      DELETE FROM wallets
      WHERE user_id IN (
        SELECT id
        FROM users
        WHERE email LIKE $1
      )
    `,
    [`${TEST_EMAIL_PREFIX}%`],
  );

  await pool.query(
    `
      DELETE FROM users
      WHERE email LIKE $1
    `,
    [`${TEST_EMAIL_PREFIX}%`],
  );

  // This function deliberately fails wallet creation
  // for our test users, after the user insert has happened.
  await pool.query(`
    CREATE OR REPLACE FUNCTION fail_test_wallet_insert()
    RETURNS TRIGGER AS $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM users
        WHERE id = NEW.user_id
          AND email LIKE '${TEST_EMAIL_PREFIX}%'
      ) THEN
        RAISE EXCEPTION 'Intentional wallet creation failure'
          USING ERRCODE = 'P0001';
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  await pool.query(`
    CREATE TRIGGER test_wallet_insert_failure
    BEFORE INSERT ON wallets
    FOR EACH ROW
    EXECUTE FUNCTION fail_test_wallet_insert();
  `);
});

after(async () => {
  await pool.query(`
    DROP TRIGGER IF EXISTS test_wallet_insert_failure
    ON wallets;
  `);

  await pool.query(`
    DROP FUNCTION IF EXISTS fail_test_wallet_insert();
  `);

  await pool.query(
    `
      DELETE FROM wallets
      WHERE user_id IN (
        SELECT id
        FROM users
        WHERE email LIKE $1
      )
    `,
    [`${TEST_EMAIL_PREFIX}%`],
  );

  await pool.query(
    `
      DELETE FROM users
      WHERE email LIKE $1
    `,
    [`${TEST_EMAIL_PREFIX}%`],
  );

  await pool.end();
});

test('rolls back user creation when wallet creation fails', async () => {
  const email = `${TEST_EMAIL_PREFIX}${randomUUID()}@example.com`;

  await assert.rejects(
    registerUser({
      email,
      password: 'StrongTestPassword123!',
    }),
  );

  const result = await pool.query(
    `
      SELECT id, email
      FROM users
      WHERE email = $1
    `,
    [email],
  );

  assert.equal(
    result.rowCount,
    0,
    'User should not exist after wallet creation fails',
  );

  const walletResult = await pool.query(
    `
      SELECT w.id
      FROM wallets w
      JOIN users u ON u.id = w.user_id
      WHERE u.email = $1
    `,
    [email],
  );

  assert.equal(
    walletResult.rowCount,
    0,
    'Wallet should not exist after failed registration',
  );
});