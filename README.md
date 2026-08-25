# Budget App

Personal budget tracker: transactions, categories, recurring bills/income, savings accounts, and charts.
Runs on Cloudflare Workers with OpenNext and Cloudflare D1 (SQLite) as the database.

## Setup

```bash
npm install
```

## 1. Create the D1 database

```bash
npx wrangler login
npx wrangler d1 create budget-db
```

This prints a `database_id` — paste it into `wrangler.toml` under the `budget-db` binding.

## 2. Apply the schema

```bash
# local dev database
npm run db:migrate:local

# production database
npm run db:migrate:remote
```

The schema is additive. Run the migration again after pulling schema changes;
existing tables and rows are preserved, and the `savings_accounts` table is
created automatically.

For an existing database created before the affordability toggle, run the
one-time preference migration:

```bash
npm run db:migrate:remote-preferences
```

## 3. Local dev

Regular `next dev` won't have access to D1. Use the Pages-flavored dev server instead:

```bash
npm run preview
```

(This builds the Cloudflare Pages output first, then runs it with `wrangler pages dev`,
which wires up the D1 binding locally against your `--local` database.)

## 4. Savings accounts

Open `/savings` to create emergency, holiday, home deposit, retirement, or
general savings accounts. Each account supports a starting balance, target,
monthly contribution, and annual interest estimate. The page shows progress,
an estimated time to target, and a 12-month compound-interest projection.

Savings deposits and withdrawals are now entered from `/transactions`. Each
movement is logged in the transaction history and linked to its savings
account. Deleting a linked movement reverses its balance change.

Regular transactions can be labeled as `expense`, `payment`, or `income`.
Payments count as spending in the dashboard while remaining distinct in the
transaction log.

## 5. Deploy

```bash
npm run deploy
```

Deploy with `npm run deploy`. The D1 binding is read from `wrangler.toml`.
Set the production login password separately with:

```bash
npx wrangler secret put PASSWORD
```

## Notes

- The app has a password gate. Keep the password in `.dev.vars` locally or in
  the Worker secret named `PASSWORD` in production.
- Recurring items auto-post as real transactions the next time you load the
  dashboard on/after their due date (handled in `processDueRecurring` in
  `src/app/actions.ts`), and catch up automatically if you don't open the app
  for a while.
- All amounts are unitless — labeled "kr" in the UI, change that in
  `page.tsx` / `transactions/page.tsx` if you want a different currency.
