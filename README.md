# Budget App v2

Personal budget tracker: transactions, categories, recurring bills/income, savings accounts, and charts.
A static Next.js site (`output: "export"`) on **Cloudflare Pages**, backed by a small API in
`functions/api/` (Pages Functions) and **Cloudflare D1** (SQLite). Same layout as jackknife-app.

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

## 3. Secrets

The API needs two secrets. For local dev, put them in `.dev.vars` (git-ignored):

```
SESSION_SECRET=any-long-random-string
SIGNUP_CODE=the-invite-code-for-new-accounts
```

In production set them on the Pages project (Settings -> Variables and Secrets, or
`npx wrangler pages secret put SESSION_SECRET --project-name=budget-app`). Reuse the
existing `SESSION_SECRET` (or `PASSWORD`) value and everyone stays signed in across the move.
Do not also list them under `[vars]` in `wrangler.toml`.

## 4. Local dev

```bash
npm run preview   # next build, then wrangler pages dev on http://localhost:8788
```

This serves the static site and the API together against your local D1 database.
Plain `next dev` only serves the UI (no `/api`), so use it just for styling work.

## 5. Deploy

```bash
npm run deploy    # next build && wrangler pages deploy out --project-name=budget-app
```

First time only: create the Pages project (`npx wrangler pages project create budget-app`),
set the two secrets above, and point the `budget-app.will-roy.com` custom domain at the Pages
project (remove it from the old Worker first). `wrangler.toml` supplies the D1 binding.

## How it is put together

- `src/app` - pages (client components). `(app)/` is the signed-in area behind `AppShell`;
  `/login` and `/signup` are outside it.
- `src/lib/store.ts` - a tiny stale-while-revalidate cache: tabs show the last data at once and
  refresh in the background; edits update the screen first and then confirm with the server.
- `src/lib/auth.tsx` - one shared session store, remembered per tab so the shell renders instantly.
- `src/components/charts.tsx` - the donut and bar charts are plain SVG (no charting library).
- `functions/api/*` - one file per endpoint. Every handler is wrapped in `authed(...)` and filters
  its queries by the signed-in user's id.

## 6. Savings accounts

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

## Notes

- Accounts sign in with an email and an access code; new accounts need the invite code
  (`SIGNUP_CODE`). Sessions are a signed HttpOnly cookie for 30 days.
- Recurring items auto-post as real transactions the next time you load the
  dashboard on/after their due date (handled in `processDueRecurring` in
  `functions/api/_recurring.ts`), and catch up automatically if you don't open the app
  for a while.
- All amounts are unitless — labeled "kr" in the UI, change `kr` in
  `src/lib/format.ts` (and the few labels in `src/app`) for a different currency.
