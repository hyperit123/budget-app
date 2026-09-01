CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  color TEXT DEFAULT '#f59e0b'
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  amount REAL NOT NULL,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  frequency TEXT NOT NULL CHECK(frequency IN ('weekly','monthly','yearly')),
  next_due TEXT NOT NULL,
  active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS savings_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
CREATE INDEX IF NOT EXISTS idx_savings_accounts_type ON savings_accounts(type);

CREATE TABLE IF NOT EXISTS net_carryover (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  carried_amount REAL NOT NULL DEFAULT 0,
  last_processed_month TEXT NOT NULL DEFAULT ''
);

INSERT OR IGNORE INTO net_carryover (id, carried_amount, last_processed_month)
VALUES (1, 0, strftime('%Y-%m', 'now'));

CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  payday_of_month INTEGER NOT NULL DEFAULT 12 CHECK(payday_of_month BETWEEN 1 AND 28)
);

INSERT OR IGNORE INTO app_settings (id, payday_of_month) VALUES (1, 12);

-- Starter categories
INSERT OR IGNORE INTO categories (name, type, color) VALUES
  ('Salary', 'income', '#22c55e'),
  ('Groceries', 'expense', '#f59e0b'),
  ('Rent', 'expense', '#ef4444'),
  ('Transport', 'expense', '#3b82f6'),
  ('Subscriptions', 'expense', '#a855f7'),
  ('Fun', 'expense', '#ec4899'),
  ('Other', 'expense', '#94a3b8');
