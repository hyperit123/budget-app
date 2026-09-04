-- 007_users_and_ownership.sql
-- Adds a simple email + access-code user system and scopes data per user.
--
-- Ownership model:
--   categories.user_id IS NULL  -> shared / common row, visible to everyone
--   categories.user_id = <id>   -> that user's own category
--   transactions / recurring / savings_accounts .user_id = <id> -> that user's own
--   app_settings / net_carryover are now keyed by user_id (one row per user)
--
-- D1 does not enforce foreign keys, so the table rebuilds below are safe.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  access_code_hash TEXT NOT NULL,          -- SHA-256 of "budget-app:<code>", never the raw code
  created_at TEXT DEFAULT (datetime('now'))
);

-- ---- Per-user ownership columns (nullable; existing rows stay unclaimed) ----
ALTER TABLE transactions     ADD COLUMN user_id INTEGER REFERENCES users(id);
ALTER TABLE recurring        ADD COLUMN user_id INTEGER REFERENCES users(id);
ALTER TABLE savings_accounts ADD COLUMN user_id INTEGER REFERENCES users(id);

CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_user ON recurring(user_id);
CREATE INDEX IF NOT EXISTS idx_savings_user ON savings_accounts(user_id);

-- ---- Rebuild categories: uniqueness becomes per-user, NULL user = shared ----
CREATE TABLE categories_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  color TEXT DEFAULT '#f59e0b'
);
INSERT INTO categories_new (id, user_id, name, type, color)
  SELECT id, NULL, name, type, color FROM categories;   -- existing categories become shared
DROP TABLE categories;
ALTER TABLE categories_new RENAME TO categories;

-- NULLs compare distinct in SQLite, so this still allows one shared set plus per-user names
CREATE UNIQUE INDEX idx_categories_user_name ON categories(user_id, name);
CREATE INDEX idx_categories_shared ON categories(user_id);

-- ---- Per-user settings (replace the id=1 singleton rows) ----
-- These tables hold only defaults, so it is safe to drop and recreate them.
DROP TABLE IF EXISTS app_settings;
CREATE TABLE app_settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  payday_of_month INTEGER NOT NULL DEFAULT 12 CHECK(payday_of_month BETWEEN 1 AND 28)
);

DROP TABLE IF EXISTS net_carryover;
CREATE TABLE net_carryover (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  carried_amount REAL NOT NULL DEFAULT 0,
  last_processed_month TEXT NOT NULL DEFAULT ''
);

-- ---- After you create your account, claim the existing data (run once, by hand):
--   UPDATE transactions     SET user_id = 1 WHERE user_id IS NULL;
--   UPDATE recurring        SET user_id = 1 WHERE user_id IS NULL;
--   UPDATE savings_accounts SET user_id = 1 WHERE user_id IS NULL;
-- Leave categories.user_id NULL for the ones you want everyone to share.
