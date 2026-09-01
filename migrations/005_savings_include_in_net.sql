ALTER TABLE savings_accounts ADD COLUMN include_in_net INTEGER NOT NULL DEFAULT 1 CHECK(include_in_net IN (0, 1));
