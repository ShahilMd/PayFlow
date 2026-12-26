/**
 * Shape of a row in the `wallets` table.
 * `balance_paise` is BIGINT, which `pg` returns as a string by default.
 */
export interface WalletRow {
  id: string;
  user_id: string;
  currency: string;
  balance_paise: string;
  created_at: Date;
  updated_at: Date;
}

/** Payload used when inserting a new wallet row. */
export interface NewWallet {
  id: string;
  userId: string;
  currency: string;
}
