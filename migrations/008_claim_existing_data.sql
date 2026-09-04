-- 008_claim_existing_data.sql
-- Run this ONCE on remote AFTER migration 007 and AFTER you have created your
-- account (which becomes users.id = 1). It assigns all the pre-existing data to
-- your account and restores the payday setting that migration 007 reset.
--
-- If your account is not id 1, change the 1s below first:
--   SELECT id, email FROM users;

UPDATE transactions     SET user_id = 1 WHERE user_id IS NULL;
UPDATE recurring        SET user_id = 1 WHERE user_id IS NULL;
UPDATE savings_accounts SET user_id = 1 WHERE user_id IS NULL;

-- Keep the 7 seeded starters shared; move your custom category to your account.
UPDATE categories SET user_id = 1 WHERE name = 'Random money';

-- Restore payday (was 10 before the migration).
INSERT INTO app_settings (user_id, payday_of_month) VALUES (1, 10)
  ON CONFLICT(user_id) DO UPDATE SET payday_of_month = 10;
