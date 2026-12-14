import assert from 'node:assert/strict';
import { test } from 'node:test';

import { authenticate } from '../../src/middleware/authenticate.js';
import { generateAccessToken } from '../../src/shared/token.js';
import { AuthenticationError } from '../../src/errors/index.js';

interface MockRequest {
  headers: Record<string, string | undefined>;
  user?: { id: string };
}

interface MockResponse {
  headers: Record<string, string>;
}

function runMiddleware(
  headers: Record<string, string | undefined>,
): Promise<{ nextArg: unknown; headers: MockResponse['headers']; user: MockRequest['user'] }> {
  const req: MockRequest = { headers };
  const res: MockResponse = { headers: {} };

  const expressResponse = {
    setHeader(name: string, value: string): void {
      res.headers[name.toLowerCase()] = value;
    },
  };

  return new Promise((resolve) => {
    void authenticate(req as never, expressResponse as never, (error?: unknown) => {
      resolve({ nextArg: error, headers: res.headers, user: req.user });
    });
  });
}

test('rejects a missing Authorization header', async () => {
  const { nextArg, headers } = await runMiddleware({});

  assert.ok(nextArg instanceof AuthenticationError);
  assert.equal((nextArg as Error).message, 'Authentication required');
  assert.equal(headers['www-authenticate'], 'Bearer');
});

test('rejects a malformed Authorization header', async () => {
  const { nextArg, headers } = await runMiddleware({ authorization: 'Basic dXNlcjpwYXNz' });

  assert.ok(nextArg instanceof AuthenticationError);
  assert.equal((nextArg as Error).message, 'Invalid authorization header');
  assert.equal(headers['www-authenticate'], 'Bearer');
});

test('rejects an unverifiable token', async () => {
  const { nextArg } = await runMiddleware({ authorization: 'Bearer not.a.real.token' });

  assert.ok(nextArg instanceof AuthenticationError);
  assert.equal((nextArg as Error).message, 'Invalid or expired access token');
});

test('attaches the user for a valid token', async () => {
  const token = await generateAccessToken('user-123');
  const { nextArg, user } = await runMiddleware({ authorization: `Bearer ${token}` });

  assert.equal(nextArg, undefined, 'valid tokens must call next() without an error');
  assert.deepEqual(user, { id: 'user-123' });
});
