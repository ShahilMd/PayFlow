import type { PoolClient } from 'pg';

import { query } from '../../../database/index.js';

/** A user as the auth service needs to see it. */
export interface UserCredentialRecord {
  id: string;
  email: string;
  passwordHash: string;
}

interface UserProfileRow {
  user_id: string;
  email: string;
  wallet_id: string | null;
  currency: string | null;
}

export interface UserProfileRecord {
  id: string;
  email: string;
  wallet: {
    id: string;
    currency: string;
  } | null;
}

export interface NewUser {
  id: string;
  email: string;
  passwordHash: string;
}

export interface NewWallet {
  id: string;
  userId: string;
  currency: string;
}

/**
 * Persistence contract for the auth module.
 *
 * The service depends on this interface, not on SQL, so the storage strategy
 * can change without touching business rules.
 */
export interface IAuthRepository {
  findUserByEmail(email: string): Promise<UserCredentialRecord | null>;
  insertUser(client: PoolClient, user: NewUser): Promise<void>;
  insertWallet(client: PoolClient, wallet: NewWallet): Promise<void>;
  getUserProfileById(userId: string): Promise<UserProfileRecord | null>;
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
}



/** SQL for the auth module. Writes receive an explicit client so they can join a transaction. */
export class AuthRepository implements IAuthRepository {
  public async findUserByEmail(email: string): Promise<UserCredentialRecord | null> {
    const result = await query<UserRow>(
      `
        SELECT id, email, password_hash
        FROM users
        WHERE email = $1
        LIMIT 1
      `,
      [email],
    );

    const row = result.rows[0];

    if (!row) {
      return null;
    }

    return { id: row.id, email: row.email, passwordHash: row.password_hash };
  }

  public async insertUser(client: PoolClient, user: NewUser): Promise<void> {
    await client.query(
      `
        INSERT INTO users (id, email, password_hash)
        VALUES ($1, $2, $3)
      `,
      [user.id, user.email, user.passwordHash],
    );
  }

  public async insertWallet(client: PoolClient, wallet: NewWallet): Promise<void> {
    await client.query(
      `
        INSERT INTO wallets (id, user_id, currency)
        VALUES ($1, $2, $3)
      `,
      [wallet.id, wallet.userId, wallet.currency],
    );
  }

  public async getUserProfileById(
    userId: string
  ): Promise<UserProfileRecord | null> {
    const result = await query<UserProfileRow>(
      `
      SELECT
        u.id AS user_id,
        u.email,
        w.id AS wallet_id,
        w.currency
      FROM users u
      LEFT JOIN wallets w ON w.user_id = u.id
      WHERE u.id = $1;
      `,
      [userId]
    );
  
    const row = result.rows[0];
  
    if (!row) {
      return null;
    }
  
    return {
      id: row.user_id,
      email: row.email,
      wallet: row.wallet_id
        ? {
            id: row.wallet_id,
            currency: row.currency!,
          }
        : null,
    };
  }

}
