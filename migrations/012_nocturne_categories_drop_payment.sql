-- 012_nocturne_categories_drop_payment.sql
-- 1. Recolour the shared starter categories with the Nocturne palette.
-- 2. Retire the "payment" transaction type. Payments already counted as
--    spending, so they become plain expenses and no totals change.
--    (The column's CHECK still allows 'payment'; nothing creates it any more.)

UPDATE categories SET color = '#9184d9' WHERE user_id IS NULL AND name = 'Salary';
UPDATE categories SET color = '#796cbf' WHERE user_id IS NULL AND name = 'Groceries';
UPDATE categories SET color = '#b5abfc' WHERE user_id IS NULL AND name = 'Rent';
UPDATE categories SET color = '#b2b6ca' WHERE user_id IS NULL AND name = 'Transport';
UPDATE categories SET color = '#5d5294' WHERE user_id IS NULL AND name = 'Subscriptions';
UPDATE categories SET color = '#d2cefd' WHERE user_id IS NULL AND name = 'Fun';
UPDATE categories SET color = '#75798c' WHERE user_id IS NULL AND name = 'Other';

UPDATE transactions SET transaction_kind = 'expense' WHERE transaction_kind = 'payment';
