
-- Migration: 001_create_users_and_wallets.sql

-- =========================================
-- USERS TABLE
-- =========================================

CREATE TABLE users (
    id UUID PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- =========================================
-- WALLETS TABLE
-- =========================================

CREATE TABLE wallets (
    id UUID PRIMARY KEY,

    user_id UUID NOT NULL UNIQUE
        REFERENCES users(id)
        ON DELETE NO ACTION,

    currency CHAR(3) NOT NULL DEFAULT 'INR'
        CHECK (currency = 'INR'),

    balance_paise BIGINT NOT NULL DEFAULT 0
        CHECK (balance_paise >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
