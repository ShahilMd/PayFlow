import type { z } from 'zod';

import type { loginSchema, registerSchema } from '../schemas/auth.schema.js';

/** Request bodies accepted by the auth endpoints (inferred from the Zod schemas). */
export type RegisterDto = z.infer<typeof registerSchema>;
export type LoginDto = z.infer<typeof loginSchema>;

export interface RegisterResponseDto {
  userId: string;
  email: string;
  walletId: string;
  currency: string;
}

export interface LoginResponseDto {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: {
    id: string;
    email: string;
  };
}

export interface ProfileResponseDto{
  user:  {
    id: string,
    email: string,
    wallet: {
      id:string,
      currency: string
    } | null
  }
}
