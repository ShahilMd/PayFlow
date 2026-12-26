import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const splitCommaSeparated = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),

  API_VERSION: z.string().min(1).default('v1'),
  BASE_URL: z.string().min(1).default('/api'),
  SERVER_URL: z.string().min(1).default('http://localhost:'),

  CORS_ORIGIN: z
    .string()
    .min(1, 'CORS_ORIGIN cannot be empty')
    .transform(splitCommaSeparated)
    .pipe(z.array(z.string().url('Each CORS origin must be a valid URL')).min(1)),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  TEST_DATABASE_URL: z.string().min(1, 'TEST_DATABASE_URL is required'),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ACCESS_TOKEN_TTL: z
    .string()
    .regex(/^\d+[smhdw]$/, 'JWT_ACCESS_TOKEN_TTL must look like 15m, 24h or 30d')
    .default('15m'),
  JWT_REFRESH_TOKEN_TTL: z
    .string()
    .regex(/^\d+[smhdw]$/, 'JWT_REFRESH_TOKEN_TTL must look like 15m, 24h or 30d')
    .default('30d'),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error('Invalid environment configuration');
  console.error(z.flattenError(result.error).fieldErrors);
  process.exit(1);
}

export const config = result.data;

export const isDevelopment = config.NODE_ENV === 'development';
export const isTest = config.NODE_ENV === 'test';
export const isProduction = config.NODE_ENV === 'production';

export type Config = typeof config;
