import { z } from 'zod';

import { loginSchema, refreshSchema, registerSchema } from '../../auth/schemas/auth.schema.js';
import type { JsonSchema } from './types.js';

function toJsonSchema(schema: z.ZodType, io: 'input' | 'output' = 'output'): JsonSchema {
  const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(schema, {
    io,
    unrepresentable: 'any',
  }) as JsonSchema & { $schema?: string };

  return jsonSchema;
}

const healthResponseSchema = z.object({
  success: z.literal(true),
  statusCode: z.literal(200),
  message: z.string(),
});

const registerDataSchema = z.object({
  userId: z.uuid(),
  email: z.email(),
  walletId: z.uuid(),
  currency: z.string(),
});

const registerResponseSchema = z.object({
  success: z.literal(true),
  statusCode: z.literal(201),
  message: z.string(),
  data: registerDataSchema,
});

const loginResponseSchema = z.object({
  success: z.literal(true),
  statusCode: z.literal(200),
  message: z.string(),
  data: z.object({
    accessToken: z.string(),
    refreshToken: z.string(),
    tokenType: z.literal('Bearer'),
    expiresIn: z.string(),
    user: z.object({
      id: z.uuid(),
      email: z.email(),
    }),
  }),
});

const refreshResponseSchema = z.object({
  success: z.literal(true),
  statusCode: z.literal(200),
  message: z.string(),
  data: z.object({
    accessToken: z.string(),
    refreshToken: z.string(),
    tokenType: z.literal('Bearer'),
    expiresIn: z.string(),
  }),
});

const logoutResponseSchema = z.object({
  success: z.literal(true),
  statusCode: z.literal(200),
  message: z.string(),
});

const profileResponseSchema = z.object({
  success: z.literal(true),
  statusCode: z.literal(200),
  message: z.string(),
  data: z.object({
    user: z.object({
      id: z.uuid(),
      email: z.email(),
      wallet: z
        .object({
          id: z.uuid(),
          currency: z.string(),
        })
        .nullable(),
    }),
  }),
});

const sessionResponseSchema = z.object({
  success: z.literal(true),
  statusCode: z.literal(200),
  message: z.string(),
  data: z.object({
    total: z.number().int(),
    sessions: z.array(
      z.object({
        id: z.uuid(),
        createdAt: z.iso.datetime(),
        lastUsedAt: z.iso.datetime(),
        expiresAt: z.iso.datetime(),
        userAgent: z.string().nullable(),
        ipAddress: z.string().nullable(),
      }),
    ),
  }),
});

const errorResponseSchema = z.object({
  success: z.literal(false),
  statusCode: z.number().int(),
  message: z.string(),
  errors: z
    .array(
      z.object({
        field: z.string(),
        message: z.string(),
      }),
    )
    .optional(),
  stack: z.string().optional(),
});

const rateLimitResponseSchema = z.object({
  error: z.literal('Too Many Requests'),
  retryAfter: z.number(),
});

export const openApiSchemas = {
  RegisterRequest: toJsonSchema(registerSchema, 'input'),
  LoginRequest: toJsonSchema(loginSchema, 'input'),
  RefreshRequest: toJsonSchema(refreshSchema, 'input'),
  HealthResponse: toJsonSchema(healthResponseSchema),
  RegisterResponse: toJsonSchema(registerResponseSchema),
  LoginResponse: toJsonSchema(loginResponseSchema),
  RefreshResponse: toJsonSchema(refreshResponseSchema),
  LogoutResponse: toJsonSchema(logoutResponseSchema),
  ProfileResponse: toJsonSchema(profileResponseSchema),
  SessionResponse: toJsonSchema(sessionResponseSchema),
  ErrorResponse: toJsonSchema(errorResponseSchema),
  RateLimitResponse: toJsonSchema(rateLimitResponseSchema),
} satisfies Record<string, JsonSchema>;
