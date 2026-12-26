/**
 * Shape of a row in the `refresh_tokens` table.
 * Only the SHA-256 hash of the token is stored, never the raw token.
 */
export interface RefreshTokenRow {
  id: string;
  session_id: string;
  token_hash: string;
  created_at: Date;
  expires_at: Date;
  used_at: Date | null;
  revoked_at: Date | null;
}

/** Payload used when issuing a new refresh token. */
export interface NewRefreshToken {
  id: string;
  sessionId: string;
  tokenHash: string;
  expiresAt: Date;
}
