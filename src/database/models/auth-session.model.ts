/**
 * Shape of a row in the `auth_sessions` table.
 * Column names stay snake_case so they match what `pg` returns.
 */
export interface AuthSessionRow {
  id: string;
  user_id: string;
  created_at: Date;
  last_used_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
  user_agent: string | null;
  ip_address: string | null;
}

/** Payload used when creating a new auth session. */
export interface NewAuthSession {
  id: string;
  userId: string;
  expiresAt: Date;
  userAgent?: string | null;
  ipAddress?: string | null;
}
