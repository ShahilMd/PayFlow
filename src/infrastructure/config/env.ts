import { z } from "zod"
import dotenv from "dotenv"

dotenv.config()

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(8080),
    API_VERSION: z.string().default('v1'),
    BASE_URL: z.string().default('/api'),
    CORS_ORIGIN: z
        .string()
        .min(1, "CORS ORIGIN cannot be empty")
        .transform((val) =>
            val
                .split(',')
                .map((origin) => origin.trim())
                .filter(Boolean)
        )
        .pipe(
            z
                .array(
                    z.string().url("Each CORS_ORIGIN must be valid URL")
                        .min(1, "At least one valid Orign Required")
                )
        ),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL must be a valid URL'),

    TEST_DATABASE_URL: z.string().min(1, 'TEST_DATABASE_URL must be a valid URL'),

    // JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    // JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    // JWT_EXPIRE_TIME: z.string().default('15m'),
    // JWT_REFRESH_EXPIRE_TIME: z.string().default('7d'),

    // CLIENT_URL: z.url('CLIENT_URL must be a valid URL'),

    // BCRYPT_SALT_ROUNDS: z.coerce.number().min(10).max(15).default(12),

    // COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET must be at least 32 characters'),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
    console.error("Invalid Enviroment Configuration")

    console.error(z.flattenError(parsed.error).fieldErrors)

    process.exit(1)
}

export const config = parsed.data