-- 013_jade_paper_categories.sql
-- Recolour the shared starter categories with the Jade Paper palette
-- (mid-tones that read on both the light and dark ground).

UPDATE categories SET color = '#2f9a80' WHERE user_id IS NULL AND name = 'Salary';
UPDATE categories SET color = '#df6a37' WHERE user_id IS NULL AND name = 'Groceries';
UPDATE categories SET color = '#7cc4b0' WHERE user_id IS NULL AND name = 'Rent';
UPDATE categories SET color = '#87918c' WHERE user_id IS NULL AND name = 'Transport';
UPDATE categories SET color = '#efa47f' WHERE user_id IS NULL AND name = 'Subscriptions';
UPDATE categories SET color = '#0c7a63' WHERE user_id IS NULL AND name = 'Fun';
UPDATE categories SET color = '#65706b' WHERE user_id IS NULL AND name = 'Other';
