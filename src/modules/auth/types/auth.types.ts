import type { z } from 'zod';

import type { loginSchema, refreshSchema, registerSchema } from '../schemas/auth.schema.js';

/** Request bodies accepted by the auth endpoints (inferred from the Zod schemas). */
export type RegisterDto = z.infer<typeof registerSchema>;
export type LoginDto = z.infer<typeof loginSchema>;
export type RefreshDto = z.infer<typeof refreshSchema>;

/** Optional request metadata recorded on the login session. */
export interface LoginContext {
  userAgent?: string | null;
  ipAddress?: string | null;
}

export interface RegisterResponseDto {
  userId: string;
  email: string;
  walletId: string;
  currency: string;
}

export interface LoginResponseDto {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: {
    id: string;
    email: string;
  };
}

export interface ProfileResponseDto {
  user: {
    id: string;
    email: string;
    wallet: {
      id: string;
      currency: string;
    } | null;
  };
}

export interface RefreshResponseDto {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
}

export interface AuthSessionDto {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent: string | null;
  ipAddress: string | null;
}

export interface AuthSessionResponseDto {
  total: number;
  sessions: AuthSessionDto[];
}
