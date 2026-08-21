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

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);

-- Starter categories
INSERT OR IGNORE INTO categories (name, type, color) VALUES
  ('Salary', 'income', '#22c55e'),
  ('Groceries', 'expense', '#f59e0b'),
  ('Rent', 'expense', '#ef4444'),
  ('Transport', 'expense', '#3b82f6'),
  ('Subscriptions', 'expense', '#a855f7'),
  ('Fun', 'expense', '#ec4899'),
  ('Other', 'expense', '#94a3b8');
