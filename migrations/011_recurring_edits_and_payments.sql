-- 011_recurring_edits_and_payments.sql
-- Recurring items: edits (now or from the next pay day, with history), "due on
-- pay day", and a record of every posting so a bill can be paid early and undone.
-- Savings accounts: "add to net available" with an amount.

-- 1 = due on pay day (the weekend-adjusted pay date) instead of a fixed date.
ALTER TABLE recurring ADD COLUMN due_on_payday INTEGER NOT NULL DEFAULT 0 CHECK(due_on_payday IN (0, 1));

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

-- A slice of a savings balance that counts toward net available (the daily amount).
ALTER TABLE savings_accounts ADD COLUMN add_to_net INTEGER NOT NULL DEFAULT 0 CHECK(add_to_net IN (0, 1));
ALTER TABLE savings_accounts ADD COLUMN add_to_net_amount REAL NOT NULL DEFAULT 0 CHECK(add_to_net_amount >= 0);
