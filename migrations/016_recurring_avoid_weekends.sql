-- 016_recurring_avoid_weekends.sql
-- Recurring items can avoid weekends like pay day does: an occurrence that lands on
-- a Saturday or Sunday is due on the Friday before. next_due holds that moved date,
-- so due_day keeps the real day of month the item returns to the next time round.

ALTER TABLE recurring ADD COLUMN avoid_weekends INTEGER NOT NULL DEFAULT 0 CHECK(avoid_weekends IN (0, 1));
ALTER TABLE recurring ADD COLUMN due_day INTEGER CHECK(due_day BETWEEN 1 AND 31);
