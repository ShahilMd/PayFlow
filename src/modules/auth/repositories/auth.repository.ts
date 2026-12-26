import type { PoolClient } from 'pg';

import { query } from '../../../database/index.js';
import type {
  NewAuthSession,
  NewRefreshToken,
  NewUser,
  NewWallet,
  UserRow,
} from '../../../database/index.js';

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

export interface RefreshTokenRecord {
  id: string;
  session_id: string;
  token_hash: string;

  created_at: Date;
  expires_at: Date;

  used_at: Date | null;
  revoked_at: Date | null;
}

export interface SessionWithUserRecord {
  user_id: string;
  email: string;

  session_id: string;
  created_at: Date;
  last_used_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}

export interface AuthSessionRecord {
  id: string;
  user_id: string;
  created_at: Date;
  last_used_at: Date;
  expires_at: Date;
  user_agent: string | null;
  ip_address: string | null;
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
  insertSession(client: PoolClient, session: NewAuthSession): Promise<void>;
  findRefreshTokenForUpdate(
    client: PoolClient,
    tokenHash: string,
  ): Promise<RefreshTokenRecord | null>;
  findSessionWithUserById(
    client: PoolClient,
    sessionId: string,
  ): Promise<SessionWithUserRecord | null>;
  findActiveSessionsByUserId(userId: string): Promise<AuthSessionRecord[]>;
  revokeSession(client: PoolClient, sessionId: string, userId?: string): Promise<void>;
  markRefreshTokenUsed(client: PoolClient, tokenId: string): Promise<void>;
  insertRefreshToken(client: PoolClient, token: NewRefreshToken): Promise<void>;
  updateSessionLastUsed(client: PoolClient, sessionId: string): Promise<void>;
  isSessionActive(sessionId: string, userId: string): Promise<boolean>;
}

/** SQL for the auth module. Writes receive an explicit client so they can join a transaction. */
export class AuthRepository implements IAuthRepository {
  public async findUserByEmail(email: string): Promise<UserCredentialRecord | null> {
    const result = await query<Pick<UserRow, 'id' | 'email' | 'password_hash'>>(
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

  public async getUserProfileById(userId: string): Promise<UserProfileRecord | null> {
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
      [userId],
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

  public async insertSession(client: PoolClient, session: NewAuthSession): Promise<void> {
    await client.query(
      `
        INSERT INTO auth_sessions (id, user_id, expires_at, user_agent, ip_address)
        VALUES ($1, $2, $3, $4, $5)
      `,
      [
        session.id,
        session.userId,
        session.expiresAt,
        session.userAgent ?? null,
        session.ipAddress ?? null,
      ],
    );
  }

  public async findRefreshTokenForUpdate(
    client: PoolClient,
    tokenHash: string,
  ): Promise<RefreshTokenRecord | null> {
    const result = await client.query<RefreshTokenRecord>(
      `
        SELECT
          id,
          session_id,
          token_hash,
          created_at,
          expires_at,
          used_at,
          revoked_at
        FROM refresh_tokens
        WHERE token_hash = $1
        FOR UPDATE
      `,
      [tokenHash],
    );

    return result.rows[0] ?? null;
  }

  public async findSessionWithUserById(
    client: PoolClient,
    sessionId: string,
  ): Promise<SessionWithUserRecord | null> {
    const result = await client.query<SessionWithUserRecord>(
      `
        SELECT
          u.id AS user_id,
          u.email,
          s.id AS session_id,
          s.created_at,
          s.last_used_at,
          s.expires_at,
          s.revoked_at
        FROM auth_sessions s
        INNER JOIN users u
          ON u.id = s.user_id
        WHERE s.id = $1
      `,
      [sessionId],
    );

    return result.rows[0] ?? null;
  }

  public async findActiveSessionsByUserId(userId: string): Promise<AuthSessionRecord[]> {
    const result = await query<AuthSessionRecord>(
      `
        SELECT
          id,
          user_id,
          created_at,
          last_used_at,
          expires_at,
          user_agent,
          ip_address
        FROM auth_sessions
        WHERE user_id = $1
          AND revoked_at IS NULL
          AND expires_at > CURRENT_TIMESTAMP
        ORDER BY last_used_at DESC
      `,
      [userId],
    );

    return result.rows;
  }

  public async revokeSession(
    client: PoolClient,
    sessionId: string,
    userId?: string,
  ): Promise<void> {
    // Revoke tokens first, then the session, to keep lock order consistent
    // with refresh (token row first, session row afterwards).
    await client.query(
      `
        UPDATE refresh_tokens
        SET revoked_at = CURRENT_TIMESTAMP
        WHERE session_id = $1
          AND revoked_at IS NULL
          AND EXISTS (
            SELECT 1
            FROM auth_sessions
            WHERE id = $1
              AND ($2::uuid IS NULL OR user_id = $2::uuid)
          )
      `,
      [sessionId, userId ?? null],
    );

    await client.query(
      `
        UPDATE auth_sessions
        SET revoked_at = CURRENT_TIMESTAMP
        WHERE id = $1
          AND ($2::uuid IS NULL OR user_id = $2::uuid)
          AND revoked_at IS NULL
      `,
      [sessionId, userId ?? null],
    );
  }

  public async markRefreshTokenUsed(client: PoolClient, tokenId: string): Promise<void> {
    await client.query(
      `
        UPDATE refresh_tokens
        SET used_at = CURRENT_TIMESTAMP
        WHERE id = $1 AND revoked_at IS NULL
      `,
      [tokenId],
    );
  }

  public async insertRefreshToken(client: PoolClient, token: NewRefreshToken): Promise<void> {
    await client.query(
      `
        INSERT INTO refresh_tokens (id, session_id, token_hash, expires_at)
        VALUES ($1, $2, $3, $4)
      `,
      [token.id, token.sessionId, token.tokenHash, token.expiresAt],
    );
  }

  public async updateSessionLastUsed(client: PoolClient, sessionId: string): Promise<void> {
    await client.query(
      `
        UPDATE auth_sessions
        SET last_used_at = CURRENT_TIMESTAMP
        WHERE id = $1 AND revoked_at IS NULL
      `,
      [sessionId],
    );
  }

  public async isSessionActive(sessionId: string, userId: string): Promise<boolean> {
    const result = await query(
      `
        SELECT 1
        FROM auth_sessions
        WHERE id = $1
          AND user_id = $2
          AND revoked_at IS NULL
          AND expires_at > CURRENT_TIMESTAMP
        LIMIT 1
      `,
      [sessionId, userId],
    );

    return (result.rowCount ?? 0) > 0;
  }
}
