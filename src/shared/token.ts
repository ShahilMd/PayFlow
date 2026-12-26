import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

import { config } from '../config/env.js';
import { AuthenticationError } from '../errors/index.js';

const JWT_ALGORITHM = 'HS256';
const JWT_ISSUER = 'payflow-api';
const JWT_AUDIENCE = 'payflow-client';
const REFRESH_TOKEN_BYTES = 32;

const secret = new TextEncoder().encode(config.JWT_SECRET);

export interface AccessTokenPayload {
  userId: string;
  sessionId: string;
}

export async function generateAccessToken({
  userId,
  sessionId,
}: AccessTokenPayload): Promise<string> {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: JWT_ALGORITHM, typ: 'JWT' })
    .setSubject(userId)
    .setJti(randomUUID())
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(config.JWT_ACCESS_TOKEN_TTL)
    .sign(secret);
}

export function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
}

/**
 * Refresh tokens are 256-bit random values, so a deterministic SHA-256 hash
 * is enough to look them up by index while never storing the raw token.
 */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      requiredClaims: ['sub', 'sid', 'iat', 'exp'],
    });

    if (
      typeof payload.sub !== 'string' ||
      payload.sub.trim().length === 0 ||
      typeof payload.sid !== 'string' ||
      payload.sid.trim().length === 0
    ) {
      throw new AuthenticationError('Invalid access token claims');
    }

    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    throw new AuthenticationError('Invalid or expired access token');
  }
}
