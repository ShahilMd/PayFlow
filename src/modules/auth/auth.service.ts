import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';

import { withTransaction } from '../../infrastructure/database/transaction.js';
import type { RegisterInput } from './auth.schema.js';
import { EmailAlreadyRegisteredError } from '../../infrastructure/errors/index.js';
import { isUniqueViolation } from '../../infrastructure/database/database-errors.js';

interface RegisterResult {
  userId: string;
  email: string;
  walletId: string;
  currency: string;
}



export const registerUser = async (
  input: RegisterInput,
): Promise<RegisterResult> => {
  const userId = randomUUID();
  const walletId = randomUUID();

  // Hash before opening the database transaction.
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });

  try {
    return await withTransaction(async (client) => {
      await client.query(
        `
          INSERT INTO users (
            id,
            email,
            password_hash
          )
          VALUES ($1, $2, $3)
        `,
        [userId, input.email, passwordHash],
      );

      await client.query(
        `
          INSERT INTO wallets (
            id,
            user_id,
            currency
          )
          VALUES ($1, $2, $3)
        `,
        [walletId, userId, 'INR'],
      );

      return {
        userId,
        email: input.email,
        walletId,
        currency: 'INR',
      };
    });
  } catch (error) {
    if (
        isUniqueViolation(error)
    ) {
      throw new EmailAlreadyRegisteredError();
    }

    throw error;
  }
};