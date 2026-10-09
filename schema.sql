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
  savings_direction TEXT CHECK(savings_direction IN ('deposit','withdraw'))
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
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_user ON recurring(user_id);
CREATE INDEX IF NOT EXISTS idx_savings_user ON savings_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_savings_accounts_type ON savings_accounts(type);

CREATE TABLE IF NOT EXISTS net_carryover (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  carried_amount REAL NOT NULL DEFAULT 0,
  last_processed_month TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS app_settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  payday_of_month INTEGER NOT NULL DEFAULT 12 CHECK(payday_of_month BETWEEN 1 AND 28)
);

-- Starter categories are shared (user_id NULL) so every account sees them.
INSERT OR IGNORE INTO categories (user_id, name, type, color) VALUES
  (NULL, 'Salary', 'income', '#22c55e'),
  (NULL, 'Groceries', 'expense', '#f59e0b'),
  (NULL, 'Rent', 'expense', '#ef4444'),
  (NULL, 'Transport', 'expense', '#3b82f6'),
  (NULL, 'Subscriptions', 'expense', '#a855f7'),
  (NULL, 'Fun', 'expense', '#ec4899'),
  (NULL, 'Other', 'expense', '#94a3b8');
