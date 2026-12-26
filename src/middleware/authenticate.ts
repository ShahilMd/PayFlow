import type { NextFunction, Request, RequestHandler, Response } from 'express';

import { AuthenticationError } from '../errors/index.js';
import {
  AuthRepository,
  type IAuthRepository,
} from '../modules/auth/repositories/auth.repository.js';
import { verifyAccessToken, type AccessTokenPayload } from '../shared/token.js';

const BEARER_SCHEME = 'bearer';

type SessionValidator = Pick<IAuthRepository, 'isSessionActive'>;

/**
 * Builds the auth middleware with an injectable session check so it can be
 * unit tested without a database. The exported `authenticate` uses the real
 * repository.
 */
export function createAuthenticate(sessionValidator: SessionValidator): RequestHandler {
  return async function authenticate(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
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

    let payload: AccessTokenPayload;

    try {
      payload = await verifyAccessToken(token);
    } catch {
      reject('Invalid or expired access token');
      return;
    }

    try {
      const sessionIsActive = await sessionValidator.isSessionActive(
        payload.sessionId,
        payload.userId,
      );

      if (!sessionIsActive) {
        reject('Session expired or revoked');
        return;
      }
    } catch (error) {
      next(error);
      return;
    }

    req.user = { id: payload.userId, sessionId: payload.sessionId };
    next();
  };
}

const authRepository = new AuthRepository();

/**
 * Verifies the `Authorization: Bearer <token>` header, confirms the token's
 * session is still active in PostgreSQL, and attaches the authenticated user
 * and session to the request.
 *
 * Failures are forwarded to the global error handler so every 401 uses the
 * standard error envelope instead of a hand-written body.
 */
export const authenticate = createAuthenticate(authRepository);
