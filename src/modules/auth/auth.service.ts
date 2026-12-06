import { randomUUID } from 'node:crypto';
import argon2, { type HashOptions } from 'argon2';
import type { PoolClient } from 'pg';

import { config } from '../../config/env.js';
import { isUniqueViolation, query, withTransaction } from '../../database/index.js';
import { EmailAlreadyRegisteredError, InvalidCredentialsError } from '../../errors/index.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import { generateAccessToken } from './auth.token.js';

const DEFAULT_CURRENCY = 'INR';
const ARGON2_OPTIONS: HashOptions = { type: argon2.argon2id };

export interface RegisterResult {
  userId: string;
  email: string;
  walletId: string;
  currency: string;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: {
    id: string;
    email: string;
  };
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
}

async function insertUser(
  client: PoolClient,
  user: { id: string; email: string; passwordHash: string },
): Promise<void> {
  await client.query(
    `
      INSERT INTO users (id, email, password_hash)
      VALUES ($1, $2, $3)
    `,
    [user.id, user.email, user.passwordHash],
  );
}

async function insertWallet(
  client: PoolClient,
  wallet: { id: string; userId: string; currency: string },
): Promise<void> {
  await client.query(
    `
      INSERT INTO wallets (id, user_id, currency)
      VALUES ($1, $2, $3)
    `,
    [wallet.id, wallet.userId, wallet.currency],
  );
}

export async function registerUser(input: RegisterInput): Promise<RegisterResult> {
  const user = {
    id: randomUUID(),
    email: input.email,
    // Hashing is CPU-bound, so do it before opening the database transaction.
    passwordHash: await argon2.hash(input.password, ARGON2_OPTIONS),
  };

  const wallet = {
    id: randomUUID(),
    userId: user.id,
    currency: DEFAULT_CURRENCY,
  };

  try {
    return await withTransaction(async (client) => {
      await insertUser(client, user);
      await insertWallet(client, wallet);

      return {
        userId: user.id,
        email: user.email,
        walletId: wallet.id,
        currency: wallet.currency,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new EmailAlreadyRegisteredError();
    }

    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<LoginResult> {
  const result = await query<UserRow>(
    `
      SELECT id, email, password_hash
      FROM users
      WHERE email = $1
      LIMIT 1
    `,
    [input.email],
  );

  const user = result.rows[0];

  if (!user) {
    throw new InvalidCredentialsError();
  }

  const passwordMatches = await argon2.verify(user.password_hash, input.password);

  if (!passwordMatches) {
    throw new InvalidCredentialsError();
  }

  const accessToken = await generateAccessToken(user.id);

  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn: config.JWT_ACCESS_TOKEN_TTL,
    user: {
      id: user.id,
      email: user.email,
    },
  };
}
