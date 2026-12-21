import { jwtVerify, SignJWT } from 'jose';

import { config } from '../config/env.js';
import { AuthenticationError } from '../errors/index.js';

const JWT_ALGORITHM = 'HS256';
const JWT_ISSUER = 'payflow-api';
const JWT_AUDIENCE = 'payflow-client';

const secret = new TextEncoder().encode(config.JWT_SECRET);

export interface AccessTokenPayload {
  userId: string;
}

export async function generateAccessToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: JWT_ALGORITHM, typ: 'JWT' })
    .setSubject(userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(config.JWT_ACCESS_TOKEN_TTL)
    .sign(secret);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      requiredClaims: ['sub', 'iat', 'exp'],
    });

    if (
      typeof payload.sub !== 'string' ||
       payload.sub.trim().length === 0
    ) {
      throw new AuthenticationError('Invalid access token subject');
    }

    return { userId: payload.sub };
  } catch {
    throw new AuthenticationError('Invalid or expired access token');
  }
}
