CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  access_code_hash TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Login sessions: only a hash of the cookie token is stored.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),   -- NULL = shared / common category
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  color TEXT DEFAULT '#f59e0b'
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_user_name ON categories(user_id, name);
CREATE INDEX IF NOT EXISTS idx_categories_shared ON categories(user_id);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  amount REAL NOT NULL,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  savings_account_id INTEGER REFERENCES savings_accounts(id) ON DELETE SET NULL,
  transaction_kind TEXT NOT NULL DEFAULT 'expense' CHECK(transaction_kind IN ('expense','payment','income','savings')),
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  date TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recurring (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  amount REAL NOT NULL,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  frequency TEXT NOT NULL CHECK(frequency IN ('weekly','monthly','yearly')),
  next_due TEXT NOT NULL,
  active INTEGER DEFAULT 1,
  savings_account_id INTEGER REFERENCES savings_accounts(id) ON DELETE CASCADE,
  savings_direction TEXT CHECK(savings_direction IN ('deposit','withdraw')),
  due_on_payday INTEGER NOT NULL DEFAULT 0 CHECK(due_on_payday IN (0, 1)),
  -- 1 = an occurrence on a weekend is due the Friday before; due_day is the day it is anchored to.
  avoid_weekends INTEGER NOT NULL DEFAULT 0 CHECK(avoid_weekends IN (0, 1)),
  due_day INTEGER CHECK(due_day BETWEEN 1 AND 31)
);

CREATE TABLE IF NOT EXISTS savings_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('emergency','holiday','home','retirement','general')),
  balance REAL NOT NULL DEFAULT 0 CHECK(balance >= 0),
  target REAL NOT NULL DEFAULT 0 CHECK(target >= 0),
  monthly_contribution REAL NOT NULL DEFAULT 0 CHECK(monthly_contribution >= 0),
  interest_rate REAL NOT NULL DEFAULT 0 CHECK(interest_rate >= 0),
  affordability_visible INTEGER NOT NULL DEFAULT 0 CHECK(affordability_visible IN (0, 1)),
  include_in_net INTEGER NOT NULL DEFAULT 1 CHECK(include_in_net IN (0, 1)),
  add_to_net INTEGER NOT NULL DEFAULT 0 CHECK(add_to_net IN (0, 1)),
  add_to_net_amount REAL NOT NULL DEFAULT 0 CHECK(add_to_net_amount >= 0),
  add_to_net_all INTEGER NOT NULL DEFAULT 0 CHECK(add_to_net_all IN (0, 1)),
  add_to_net_keep REAL NOT NULL DEFAULT 0 CHECK(add_to_net_keep >= 0),
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_user ON recurring(user_id);

-- Edits to an item.
--   applied_at IS NULL    -> scheduled, not in effect yet (one per item at a time)
--   applied_at is a date  -> in effect; old_* hold what it replaced (history)
-- due_day: 0 = pay day, 1-31 = day of month, NULL = unchanged / not monthly.
CREATE TABLE IF NOT EXISTS recurring_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recurring_id INTEGER NOT NULL REFERENCES recurring(id) ON DELETE CASCADE,
  effective_from TEXT NOT NULL,
  amount REAL NOT NULL,
  description TEXT,
  due_day INTEGER CHECK(due_day BETWEEN 0 AND 31),
  old_amount REAL,
  old_description TEXT,
  old_due_day INTEGER,
  applied_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_recurring_changes_item ON recurring_changes(recurring_id);
CREATE INDEX IF NOT EXISTS idx_recurring_changes_user ON recurring_changes(user_id);

-- Every occurrence that became a transaction. kind 'early' was paid by hand
-- before it was due (and can be undone); 'auto' was posted on its due date.
-- charged_to: -1 / 0 / 1 = which pay it counts against (last / this / next).
CREATE TABLE IF NOT EXISTS recurring_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recurring_id INTEGER NOT NULL REFERENCES recurring(id) ON DELETE CASCADE,
  transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  occurrence TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('early', 'auto')),
  charged_to INTEGER NOT NULL DEFAULT 0 CHECK(charged_to IN (-1, 0, 1)),
  prev_next_due TEXT,
  created_at TEXT NOT NULL DEFAULT (date('now'))
);
CREATE INDEX IF NOT EXISTS idx_recurring_posts_user ON recurring_posts(user_id, occurrence);
CREATE INDEX IF NOT EXISTS idx_recurring_posts_item ON recurring_posts(recurring_id);
CREATE INDEX IF NOT EXISTS idx_savings_user ON savings_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_savings_accounts_type ON savings_accounts(type);

CREATE TABLE IF NOT EXISTS net_carryover (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  carried_amount REAL NOT NULL DEFAULT 0,
  last_processed_month TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS app_settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  payday_of_month INTEGER NOT NULL DEFAULT 12 CHECK(payday_of_month BETWEEN 1 AND 28),
  food_overrides TEXT
);

-- Starter categories are shared (user_id NULL) so every account sees them.
INSERT OR IGNORE INTO categories (user_id, name, type, color) VALUES
  (NULL, 'Salary', 'income', '#a3b88f'),
  (NULL, 'Groceries', 'expense', '#7b9669'),
  (NULL, 'Rent', 'expense', '#5e8c9a'),
  (NULL, 'Transport', 'expense', '#9c9a86'),
  (NULL, 'Subscriptions', 'expense', '#b08a6e'),
  (NULL, 'Fun', 'expense', '#c2a85a'),
  (NULL, 'Other', 'expense', '#8a8f86');
