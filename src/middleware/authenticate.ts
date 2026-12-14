import type { NextFunction, Request, Response } from 'express';

import { AuthenticationError } from '../errors/index.js';
import { verifyAccessToken } from '../shared/token.js';

const BEARER_SCHEME = 'bearer';

/**
 * Verifies the `Authorization: Bearer <token>` header and attaches the
 * authenticated user to the request.
 *
 * Failures are forwarded to the global error handler so every 401 uses the
 * standard error envelope instead of a hand-written body.
 */
export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authorization = req.headers.authorization;
  const [scheme, token, ...extraParts] = (authorization ?? '').trim().split(/\s+/);

  const reject = (message: string): void => {
    res.setHeader('WWW-Authenticate', 'Bearer');
    next(new AuthenticationError(message));
  };

  if (!authorization || scheme?.toLowerCase() !== BEARER_SCHEME || !token || extraParts.length) {
    reject(authorization ? 'Invalid authorization header' : 'Authentication required');
    return;
  }

  try {
    const payload = await verifyAccessToken(token);

    req.user = { id: payload.userId };
    next();
  } catch {
    reject('Invalid or expired access token');
  }
}
