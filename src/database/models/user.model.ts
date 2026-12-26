/**
 * Shape of a row in the `users` table.
 * Column names stay snake_case so they match what `pg` returns.
 */
export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  created_at: Date;
  updated_at: Date;
}

/** Payload used when inserting a new user row. */
export interface NewUser {
  id: string;
  email: string;
  passwordHash: string;
}
