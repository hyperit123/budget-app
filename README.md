# Budget App

Personal budget tracker: transactions, categories, recurring bills/income, and charts.
Runs on Cloudflare Pages (free tier) with Cloudflare D1 (SQLite) as the database.

## Setup

```bash
npm install
```

## 1. Create the D1 database

```bash
npx wrangler login
npx wrangler d1 create budget-db
```

This prints a `database_id` — paste it into `wrangler.toml` in place of
`REPLACE_WITH_YOUR_D1_DATABASE_ID`.

## 2. Apply the schema

```bash
# local dev database
npm run db:migrate:local

# production database (once deployed)
npm run db:migrate:remote
```

## 3. Local dev

Regular `next dev` won't have access to D1. Use the Pages-flavored dev server instead:

```bash
npm run preview
```

(This builds the Cloudflare Pages output first, then runs it with `wrangler pages dev`,
which wires up the D1 binding locally against your `--local` database.)

## 4. Deploy

```bash
npm run deploy
```

First deploy will ask you to create/link a Pages project — accept the defaults
(project name `budget-app` is fine). After that, in the Cloudflare dashboard,
go to your Pages project → Settings → Functions → D1 database bindings, and
confirm `DB` is bound to `budget-db` (this is normally picked up automatically
from `wrangler.toml`, but worth a glance the first time).

Re-deploy any time with `npm run deploy`.

## Notes

- No auth — this is meant for single-user personal use. Don't share the URL,
  or add Cloudflare Access in front of it if you want a login wall for free.
- Recurring items auto-post as real transactions the next time you load the
  dashboard on/after their due date (handled in `processDueRecurring` in
  `src/app/actions.ts`), and catch up automatically if you don't open the app
  for a while.
- All amounts are unitless — labeled "kr" in the UI, change that in
  `page.tsx` / `transactions/page.tsx` if you want a different currency.
