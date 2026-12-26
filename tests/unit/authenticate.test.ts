import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AuthenticationError } from '../../src/errors/index.js';
import { createAuthenticate } from '../../src/middleware/authenticate.js';
import { generateAccessToken } from '../../src/shared/token.js';

interface MockRequest {
  headers: Record<string, string | undefined>;
  user?: { id: string; sessionId: string };
}

interface MockResponse {
  headers: Record<string, string>;
}

interface RunOptions {
  sessionActive?: boolean;
  sessionError?: Error;
}

function runMiddleware(
  headers: Record<string, string | undefined>,
  options: RunOptions = {},
): Promise<{
  nextArg: unknown;
  headers: MockResponse['headers'];
  user: MockRequest['user'];
  sessionChecks: number;
}> {
  const req: MockRequest = { headers };
  const res: MockResponse = { headers: {} };
  let sessionChecks = 0;

  const authenticate = createAuthenticate({
    isSessionActive: async () => {
      sessionChecks += 1;

      if (options.sessionError) {
        throw options.sessionError;
      }

      return options.sessionActive ?? true;
    },
  });

  const expressResponse = {
    setHeader(name: string, value: string): void {
      res.headers[name.toLowerCase()] = value;
    },
  };

  return new Promise((resolve) => {
    void authenticate(req as never, expressResponse as never, (error?: unknown) => {
      resolve({ nextArg: error, headers: res.headers, user: req.user, sessionChecks });
    });
  });
}

test('rejects a missing Authorization header', async () => {
  const { nextArg, headers, sessionChecks } = await runMiddleware({});

  assert.ok(nextArg instanceof AuthenticationError);
  assert.equal((nextArg as Error).message, 'Authentication required');
  assert.equal(headers['www-authenticate'], 'Bearer');
  assert.equal(sessionChecks, 0);
});

test('rejects a malformed Authorization header', async () => {
  const { nextArg, headers, sessionChecks } = await runMiddleware({
    authorization: 'Basic dXNlcjpwYXNz',
  });

  assert.ok(nextArg instanceof AuthenticationError);
  assert.equal((nextArg as Error).message, 'Invalid authorization header');
  assert.equal(headers['www-authenticate'], 'Bearer');
  assert.equal(sessionChecks, 0);
});

test('rejects an unverifiable token', async () => {
  const { nextArg, headers, sessionChecks } = await runMiddleware({
    authorization: 'Bearer not.a.real.token',
  });

  assert.ok(nextArg instanceof AuthenticationError);
  assert.equal((nextArg as Error).message, 'Invalid or expired access token');
  assert.equal(headers['www-authenticate'], 'Bearer');
  assert.equal(sessionChecks, 0);
});

test('attaches the user and session for a valid token with an active session', async () => {
  const token = await generateAccessToken({ userId: 'user-123', sessionId: 'session-123' });
  const { nextArg, user, sessionChecks } = await runMiddleware(
    { authorization: `Bearer ${token}` },
    { sessionActive: true },
  );

  assert.equal(nextArg, undefined, 'valid tokens must call next() without an error');
  assert.deepEqual(user, { id: 'user-123', sessionId: 'session-123' });
  assert.equal(sessionChecks, 1);
});

test('rejects a valid token when the session is revoked or expired', async () => {
  const token = await generateAccessToken({ userId: 'user-123', sessionId: 'session-123' });
  const { nextArg, headers, user, sessionChecks } = await runMiddleware(
    { authorization: `Bearer ${token}` },
    { sessionActive: false },
  );

  assert.ok(nextArg instanceof AuthenticationError);
  assert.equal((nextArg as Error).message, 'Session expired or revoked');
  assert.equal(headers['www-authenticate'], 'Bearer');
  assert.equal(user, undefined);
  assert.equal(sessionChecks, 1);
});

test('forwards session lookup failures to the error handler', async () => {
  const token = await generateAccessToken({ userId: 'user-123', sessionId: 'session-123' });
  const databaseError = new Error('database unavailable');
  const { nextArg, user } = await runMiddleware(
    { authorization: `Bearer ${token}` },
    { sessionError: databaseError },
  );

  assert.equal(nextArg, databaseError);
  assert.equal(user, undefined);
});
