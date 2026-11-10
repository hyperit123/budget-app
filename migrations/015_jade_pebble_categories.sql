-- 015_jade_pebble_categories.sql
-- Recolour the shared starter categories with the Jade Pebble palette: muted
-- mid-tones (sage, steel teal, clay, ochre, stone) that read on both the white
-- light-mode card and the moss dark-mode card. Categories people made themselves
-- keep the colour they picked.

UPDATE categories SET color = '#a3b88f' WHERE user_id IS NULL AND name = 'Salary';
UPDATE categories SET color = '#7b9669' WHERE user_id IS NULL AND name = 'Groceries';
UPDATE categories SET color = '#5e8c9a' WHERE user_id IS NULL AND name = 'Rent';
UPDATE categories SET color = '#9c9a86' WHERE user_id IS NULL AND name = 'Transport';
UPDATE categories SET color = '#b08a6e' WHERE user_id IS NULL AND name = 'Subscriptions';
UPDATE categories SET color = '#c2a85a' WHERE user_id IS NULL AND name = 'Fun';
UPDATE categories SET color = '#8a8f86' WHERE user_id IS NULL AND name = 'Other';
