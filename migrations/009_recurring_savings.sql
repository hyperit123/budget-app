-- 009_recurring_savings.sql
-- Lets a recurring item drive a savings account movement instead of a plain
-- transaction. When savings_account_id is set, processDueRecurring moves money
-- in/out of that account (savings_direction) rather than just logging a row.

ALTER TABLE recurring ADD COLUMN savings_account_id INTEGER REFERENCES savings_accounts(id) ON DELETE CASCADE;
ALTER TABLE recurring ADD COLUMN savings_direction TEXT CHECK(savings_direction IN ('deposit','withdraw'));
