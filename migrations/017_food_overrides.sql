-- 017_food_overrides.sql
-- The Food tab's edited figures (income, rent, subscriptions, other fixed, days) are
-- saved on the account so they follow you between devices. Stored as a JSON object of
-- the fields you changed; NULL means every figure comes from the budget.

ALTER TABLE app_settings ADD COLUMN food_overrides TEXT;
