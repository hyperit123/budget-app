PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  color TEXT DEFAULT '#f59e0b'
);
INSERT INTO "categories" ("id","name","type","color") VALUES(1,'Salary','income','#22c55e');
INSERT INTO "categories" ("id","name","type","color") VALUES(2,'Groceries','expense','#f59e0b');
INSERT INTO "categories" ("id","name","type","color") VALUES(3,'Rent','expense','#ef4444');
INSERT INTO "categories" ("id","name","type","color") VALUES(4,'Transport','expense','#3b82f6');
INSERT INTO "categories" ("id","name","type","color") VALUES(5,'Subscriptions','expense','#a855f7');
INSERT INTO "categories" ("id","name","type","color") VALUES(6,'Fun','expense','#ec4899');
INSERT INTO "categories" ("id","name","type","color") VALUES(7,'Other','expense','#94a3b8');
INSERT INTO "categories" ("id","name","type","color") VALUES(15,'Random money','income','#f59e0b');
CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount REAL NOT NULL,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  date TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
, savings_account_id INTEGER REFERENCES savings_accounts(id) ON DELETE SET NULL, transaction_kind TEXT NOT NULL DEFAULT 'expense' CHECK(transaction_kind IN ('expense','payment','income','savings')));
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(3,10384.49,'',1,'income','2026-08-21','2026-08-21 10:43:49',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(4,100,'',5,'expense','2026-05-21','2026-08-21 10:45:32',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(8,960,'dad',4,'income','2026-08-21','2026-08-21 10:54:12',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(12,4356.97,'',7,'expense','2026-08-12','2026-08-21 12:24:52',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(13,130.94,'',2,'expense','2026-08-21','2026-08-21 12:25:07',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(14,236,'',4,'expense','2026-08-21','2026-08-21 13:45:11',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(16,236,'',15,'income','2026-08-21','2026-08-21 13:46:54',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(17,60,'',2,'expense','2026-08-22','2026-08-22 14:34:44',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(19,0.5,'',6,'income','2026-08-22','2026-08-22 14:36:47',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(20,500,'Withdrawal from short term',NULL,'income','2026-08-24','2026-08-24 06:56:16',4,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(21,500,'Deposit to short term',NULL,'expense','2026-08-24','2026-08-24 06:56:32',4,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(31,5000,'Deposit to Bsu',NULL,'expense','2026-08-24','2026-08-24 08:18:22',5,'savings');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(36,120,'Cloudflair',5,'expense','2026-05-12','2026-08-24 15:44:54',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(37,400,'Withdrawal from short term',NULL,'income','2026-08-25','2026-08-25 06:15:42',4,'savings');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(38,30,'Deposit to short term',NULL,'expense','2026-08-25','2026-08-25 06:16:31',4,'savings');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(40,781,'',NULL,'expense','2026-08-25','2026-08-25 06:19:38',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(42,300,'',NULL,'expense','2026-08-25','2026-08-25 14:00:57',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(43,300,'Withdrawal from short term',NULL,'income','2026-08-25','2026-08-25 14:01:17',4,'savings');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(44,36,'',6,'expense','2026-08-26','2026-08-26 09:52:53',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(45,50,'',6,'expense','2026-08-27','2026-08-27 05:26:22',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(47,1,'',15,'income','2026-08-27','2026-08-27 06:03:58',NULL,'income');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(49,28,'',6,'expense','2026-08-27','2026-08-27 09:39:47',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(51,0.6,'',NULL,'expense','2026-08-28','2026-08-28 08:34:49',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(52,40,'',6,'expense','2026-08-28','2026-08-28 08:44:53',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(53,130,'',2,'expense','2026-08-28','2026-08-28 10:13:22',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(54,39,'',6,'expense','2026-08-28','2026-08-28 17:53:44',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(55,55,'',6,'expense','2026-08-29','2026-08-29 14:17:33',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(57,275,'Fresh',5,'expense','2026-09-01','2026-09-01 04:10:57',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(59,1080,'Withdrawal from short term',NULL,'income','2026-09-01','2026-09-01 04:13:22',4,'savings');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(62,70,'',7,'expense','2026-09-01','2026-09-01 04:15:08',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(66,735,'Deposit to short term',NULL,'expense','2026-09-01','2026-09-01 11:01:50',4,'savings');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(67,100,'Deposit to short term',NULL,'expense','2026-09-01','2026-09-01 13:53:03',4,'savings');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(68,25,'',6,'expense','2026-09-01','2026-09-01 13:53:14',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(69,41,'',6,'expense','2026-09-02','2026-09-02 14:25:13',NULL,'expense');
INSERT INTO "transactions" ("id","amount","description","category_id","type","date","created_at","savings_account_id","transaction_kind") VALUES(70,210,'Withdrawal from short term',NULL,'income','2026-09-04','2026-09-04 06:25:14',4,'savings');
CREATE TABLE recurring (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount REAL NOT NULL,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  frequency TEXT NOT NULL CHECK(frequency IN ('weekly','monthly','yearly')),
  next_due TEXT NOT NULL,
  active INTEGER DEFAULT 1
);
INSERT INTO "recurring" ("id","amount","description","category_id","type","frequency","next_due","active") VALUES(2,10384.49,'',1,'income','monthly','2026-09-21',1);
INSERT INTO "recurring" ("id","amount","description","category_id","type","frequency","next_due","active") VALUES(9,120,'Cloudflair',5,'expense','yearly','2027-05-12',1);
INSERT INTO "recurring" ("id","amount","description","category_id","type","frequency","next_due","active") VALUES(10,275,'Fresh',5,'expense','monthly','2026-10-01',1);
INSERT INTO "recurring" ("id","amount","description","category_id","type","frequency","next_due","active") VALUES(11,236,'Bus',4,'expense','monthly','2026-09-12',1);
CREATE TABLE savings_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('emergency','holiday','home','retirement','general')),
  balance REAL NOT NULL DEFAULT 0 CHECK(balance >= 0),
  target REAL NOT NULL DEFAULT 0 CHECK(target >= 0),
  monthly_contribution REAL NOT NULL DEFAULT 0 CHECK(monthly_contribution >= 0),
  interest_rate REAL NOT NULL DEFAULT 0 CHECK(interest_rate >= 0),
  created_at TEXT DEFAULT (datetime('now'))
, affordability_visible INTEGER NOT NULL DEFAULT 0 CHECK(affordability_visible IN (0, 1)), include_in_net INTEGER NOT NULL DEFAULT 1 CHECK (
  include_in_net IN (
    0,
    1
  )
));
INSERT INTO "savings_accounts" ("id","name","type","balance","target","monthly_contribution","interest_rate","created_at","affordability_visible","include_in_net") VALUES(4,'short term','general',625,0,3000,0,'2026-08-21 12:20:45',1,1);
INSERT INTO "savings_accounts" ("id","name","type","balance","target","monthly_contribution","interest_rate","created_at","affordability_visible","include_in_net") VALUES(5,'Bsu','home',21048,0,5000,6.6,'2026-08-24 08:18:08',1,0);
CREATE TABLE app_settings (
  id INTEGER PRIMARY KEY CHECK (
    id = 1
  ),
  payday_of_month INTEGER NOT NULL DEFAULT 12 CHECK (
    payday_of_month BETWEEN 1
    AND 28
  )
);
INSERT INTO "app_settings" ("id","payday_of_month") VALUES(1,10);
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('categories',22);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('transactions',70);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('recurring',12);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('savings_accounts',5);
CREATE INDEX idx_transactions_date ON transactions(date);
CREATE INDEX idx_transactions_category ON transactions(category_id);
CREATE INDEX idx_savings_accounts_type ON savings_accounts(type);
