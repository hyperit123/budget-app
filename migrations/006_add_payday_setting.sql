CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  payday_of_month INTEGER NOT NULL DEFAULT 12 CHECK(payday_of_month BETWEEN 1 AND 28)
);

INSERT OR IGNORE INTO app_settings (id, payday_of_month) VALUES (1, 12);
