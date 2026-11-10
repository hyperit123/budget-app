-- 014_net_available_keep.sql
-- "Add to net available" now has an All toggle, and the amount the user enters
-- is what to leave in savings rather than what to take out. Existing settings
-- are converted so each account adds the same as before.

ALTER TABLE savings_accounts ADD COLUMN add_to_net_all INTEGER NOT NULL DEFAULT 0 CHECK(add_to_net_all IN (0, 1));
ALTER TABLE savings_accounts ADD COLUMN add_to_net_keep REAL NOT NULL DEFAULT 0 CHECK(add_to_net_keep >= 0);

UPDATE savings_accounts SET add_to_net_all = 1 WHERE add_to_net_amount > 0 AND add_to_net_amount >= balance;
UPDATE savings_accounts SET add_to_net_keep = MAX(0, balance - add_to_net_amount) WHERE add_to_net_all = 0 AND (add_to_net = 1 OR add_to_net_amount > 0);
