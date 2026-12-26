import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';

import { pool } from '../../src/database/index.js';
import { AuthorizationError, InvalidCredentialsError } from '../../src/errors/index.js';
import { AuthRepository } from '../../src/modules/auth/repositories/auth.repository.js';
import { AuthService } from '../../src/modules/auth/services/auth.service.js';
import { hashRefreshToken, verifyAccessToken } from '../../src/shared/token.js';

const authRepository = new AuthRepository();
const authService = new AuthService(authRepository);

const TEST_EMAIL_PREFIX = 'refresh-flow-test-';
const TEST_EMAIL_PATTERN = `${TEST_EMAIL_PREFIX}%`;
const TEST_PASSWORD = 'StrongTestPassword123!';

async function deleteTestData(): Promise<void> {
  await pool.query(
    `
      DELETE FROM wallets
      WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)
    `,
    [TEST_EMAIL_PATTERN],
  );

  await pool.query(
    `
      DELETE FROM users
      WHERE email LIKE $1
    `,
    [TEST_EMAIL_PATTERN],
  );
}

async function createUser(): Promise<string> {
  const email = `${TEST_EMAIL_PREFIX}${randomUUID()}@example.com`;
  await authService.register({ email, password: TEST_PASSWORD });
  return email;
}

async function login(email: string) {
  return authService.login(
    { email, password: TEST_PASSWORD },
    { userAgent: 'refresh-test-agent', ipAddress: '127.0.0.1' },
  );
}

before(async () => {
  await deleteTestData();
});

after(async () => {
  await deleteTestData();
  await pool.end();
});

test('login creates a session and stores only the SHA-256 hash of the refresh token', async () => {
  const email = await createUser();
  const loginResult = await login(email);

  assert.equal(typeof loginResult.refreshToken, 'string');
  assert.ok(loginResult.refreshToken.length >= 32);
  assert.equal(loginResult.tokenType, 'Bearer');

  const payload = await verifyAccessToken(loginResult.accessToken);
  assert.equal(payload.userId, loginResult.user.id);
  assert.ok(payload.sessionId.length > 0);

  const sessionResult = await pool.query<{
    id: string;
    user_id: string;
    expires_at: Date;
    revoked_at: Date | null;
    user_agent: string | null;
    ip_address: string | null;
  }>(
    `
      SELECT id, user_id, expires_at, revoked_at, user_agent, ip_address
      FROM auth_sessions
      WHERE id = $1
    `,
    [payload.sessionId],
  );

  const session = sessionResult.rows[0];
  assert.ok(session, 'session row should exist');
  assert.equal(session.user_id, loginResult.user.id);
  assert.equal(session.revoked_at, null);
  assert.equal(session.user_agent, 'refresh-test-agent');
  assert.equal(session.ip_address, '127.0.0.1');
  assert.ok(session.expires_at.getTime() > Date.now());

  const tokenResult = await pool.query<{
    token_hash: string;
    expires_at: Date;
    used_at: Date | null;
    revoked_at: Date | null;
  }>(
    `
      SELECT token_hash, expires_at, used_at, revoked_at
      FROM refresh_tokens
      WHERE session_id = $1
    `,
    [payload.sessionId],
  );

  assert.equal(tokenResult.rowCount, 1);
  const tokenRow = tokenResult.rows[0];
  assert.ok(tokenRow, 'refresh token row should exist');
  assert.equal(tokenRow.token_hash, hashRefreshToken(loginResult.refreshToken));
  assert.notEqual(tokenRow.token_hash, loginResult.refreshToken);
  assert.equal(tokenRow.used_at, null);
  assert.equal(tokenRow.revoked_at, null);
  assert.equal(tokenRow.expires_at.getTime(), session.expires_at.getTime());
});

test('each login creates a separate session', async () => {
  const email = await createUser();
  const firstLogin = await login(email);
  const secondLogin = await login(email);

  const firstPayload = await verifyAccessToken(firstLogin.accessToken);
  const secondPayload = await verifyAccessToken(secondLogin.accessToken);

  assert.equal(firstPayload.userId, secondPayload.userId);
  assert.notEqual(firstPayload.sessionId, secondPayload.sessionId);
});

test('failed login creates no session', async () => {
  const email = await createUser();

  const countSessions = async (): Promise<string> => {
    const result = await pool.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM auth_sessions s
        JOIN users u ON u.id = s.user_id
        WHERE u.email = $1
      `,
      [email],
    );

    return result.rows[0]?.count ?? '0';
  };

  const sessionsBefore = await countSessions();

  await assert.rejects(
    authService.login({ email, password: 'WrongPassword123!' }),
    (error: unknown) => error instanceof InvalidCredentialsError,
  );

  assert.equal(await countSessions(), sessionsBefore);
});

test('refresh rotates the token and keeps the same session', async () => {
  const email = await createUser();
  const loginResult = await login(email);
  const originalPayload = await verifyAccessToken(loginResult.accessToken);

  const refreshed = await authService.refresh(loginResult.refreshToken);

  assert.notEqual(refreshed.refreshToken, loginResult.refreshToken);
  assert.notEqual(refreshed.accessToken, loginResult.accessToken);
  assert.equal(refreshed.tokenType, 'Bearer');

  const refreshedPayload = await verifyAccessToken(refreshed.accessToken);
  assert.deepEqual(refreshedPayload, originalPayload);

  const tokensResult = await pool.query<{
    token_hash: string;
    used_at: Date | null;
    revoked_at: Date | null;
  }>(
    `
      SELECT token_hash, used_at, revoked_at
      FROM refresh_tokens
      WHERE session_id = $1
    `,
    [originalPayload.sessionId],
  );

  assert.equal(tokensResult.rowCount, 2);

  const rowsByHash = new Map(tokensResult.rows.map((row) => [row.token_hash, row]));

  const oldTokenRow = rowsByHash.get(hashRefreshToken(loginResult.refreshToken));
  const newTokenRow = rowsByHash.get(hashRefreshToken(refreshed.refreshToken));

  assert.ok(oldTokenRow, 'old token row should exist');
  assert.ok(oldTokenRow.used_at, 'old token should be marked as used');
  assert.ok(newTokenRow, 'new token row should exist');
  assert.equal(newTokenRow.used_at, null);
  assert.equal(newTokenRow.revoked_at, null);
});

test('reusing a rotated refresh token revokes the session and persists the revocation', async () => {
  const email = await createUser();
  const loginResult = await login(email);
  const { sessionId } = await verifyAccessToken(loginResult.accessToken);
  const rotated = await authService.refresh(loginResult.refreshToken);

  await assert.rejects(
    authService.refresh(loginResult.refreshToken),
    (error: unknown) => error instanceof AuthorizationError,
  );

  const sessionResult = await pool.query<{ revoked_at: Date | null }>(
    `
      SELECT revoked_at
      FROM auth_sessions
      WHERE id = $1
    `,
    [sessionId],
  );

  assert.notEqual(sessionResult.rows[0]?.revoked_at, null);

  const tokensResult = await pool.query<{ revoked_at: Date | null }>(
    `
      SELECT revoked_at
      FROM refresh_tokens
      WHERE session_id = $1
    `,
    [sessionId],
  );

  assert.ok((tokensResult.rowCount ?? 0) >= 2);
  assert.ok(
    tokensResult.rows.every((row) => row.revoked_at !== null),
    'all refresh tokens in the reused session must be revoked',
  );

  // The rotated token cannot be used after the session is revoked either.
  await assert.rejects(
    authService.refresh(rotated.refreshToken),
    (error: unknown) => error instanceof AuthorizationError,
  );

  assert.equal(await authRepository.isSessionActive(sessionId, loginResult.user.id), false);
});

test('logout revokes the session and all its refresh tokens', async () => {
  const email = await createUser();
  const loginResult = await login(email);
  const { sessionId } = await verifyAccessToken(loginResult.accessToken);

  assert.equal(await authRepository.isSessionActive(sessionId, loginResult.user.id), true);

  await authService.logout(sessionId, loginResult.user.id);

  assert.equal(await authRepository.isSessionActive(sessionId, loginResult.user.id), false);

  const sessionResult = await pool.query<{ revoked_at: Date | null }>(
    `
      SELECT revoked_at
      FROM auth_sessions
      WHERE id = $1
    `,
    [sessionId],
  );

  assert.notEqual(sessionResult.rows[0]?.revoked_at, null);

  const tokensResult = await pool.query<{ revoked_at: Date | null }>(
    `
      SELECT revoked_at
      FROM refresh_tokens
      WHERE session_id = $1
    `,
    [sessionId],
  );

  assert.equal(tokensResult.rowCount, 1);
  assert.notEqual(tokensResult.rows[0]?.revoked_at, null);

  await assert.rejects(
    authService.refresh(loginResult.refreshToken),
    (error: unknown) => error instanceof AuthorizationError,
  );
});

test('session lists active sessions and excludes logged-out ones', async () => {
  const email = await createUser();
  const firstLogin = await login(email);
  const secondLogin = await login(email);

  const activeSessions = await authService.session(firstLogin.user.id);

  assert.equal(activeSessions.total, 2);
  assert.equal(activeSessions.sessions.length, 2);
  assert.deepEqual(
    new Set(activeSessions.sessions.map((item) => item.id)),
    new Set(
      await Promise.all([
        verifyAccessToken(firstLogin.accessToken).then((payload) => payload.sessionId),
        verifyAccessToken(secondLogin.accessToken).then((payload) => payload.sessionId),
      ]),
    ),
  );
  assert.ok(activeSessions.sessions.every((item) => item.userAgent === 'refresh-test-agent'));

  const firstPayload = await verifyAccessToken(firstLogin.accessToken);
  await authService.logout(firstPayload.sessionId, firstLogin.user.id);

  const remainingSessions = await authService.session(firstLogin.user.id);

  assert.equal(remainingSessions.total, 1);
  assert.equal(remainingSessions.sessions.length, 1);
  assert.equal(
    remainingSessions.sessions[0]?.id,
    (await verifyAccessToken(secondLogin.accessToken)).sessionId,
  );
});

test('refresh rejects an unknown refresh token', async () => {
  await assert.rejects(
    authService.refresh('not-a-real-refresh-token'),
    (error: unknown) => error instanceof AuthorizationError,
  );
});
