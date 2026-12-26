/**
 * Public surface of the database layer.
 * Modules should import from here instead of reaching into individual files.
 */
export { closeDatabasePool, verifyDatabaseConnection } from './connection.js';
export { pool } from './pool.js';
export { query } from './query.js';
export { withTransaction } from './transaction.js';
export type { IsolationLevel, TransactionOptions } from './transaction.js';
export type {
  AuthSessionRow,
  NewAuthSession,
  NewRefreshToken,
  NewUser,
  NewWallet,
  RefreshTokenRow,
  UserRow,
  WalletRow,
} from './models/index.js';
