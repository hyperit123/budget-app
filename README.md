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

## 3. Sessions and the invite code

Logins are stored in the database (a `sessions` table, only a hash of the cookie token is kept),
so signing in needs **no secret** and works the same on Production and Preview deployments.

An existing database needs the table once: `npm run db:migrate:remote-sessions` (and
`db:migrate:local-sessions` for local dev). Everyone is signed out once when it ships.

The only optional secret is `SIGNUP_CODE`, the invite code for new accounts. If it is not set,
the built-in default in `functions/api/_lib.ts` is used. To set your own (Pages keeps Production
and Preview secrets separately, so do both):

```bash
npx wrangler pages secret put SIGNUP_CODE --project-name=budget-app
npx wrangler pages secret put SIGNUP_CODE --project-name=budget-app --env preview
```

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
run the sessions migration, optionally set `SIGNUP_CODE`, and point the `budget-app.will-roy.com` custom domain at the Pages
project (remove it from the old Worker first). `wrangler.toml` supplies the D1 binding.

## How it is put together

- `src/app` - pages (client components). `(app)/` is the signed-in area behind `AppShell`;
  `/login` and `/signup` are outside it.
- `src/lib/store.ts` - a tiny stale-while-revalidate cache: tabs show the last data at once and
  refresh in the background; edits update the screen first and then confirm with the server.
- `src/lib/auth.tsx` - one shared session store, remembered per tab so the shell renders instantly.
- `src/app/globals.css` - the Nocturne design system (tokens + `.btn` `.card` `.seg` `.tag` `.table` ...), with
  Inter via `next/font` and Phosphor icons from `@phosphor-icons/web`. Retune the look in its `:root` tokens.
- `src/components/charts.tsx` - the category and monthly bars are plain divs (no charting library).
- `functions/api/*` - one file per endpoint. Every handler is wrapped in `authed(...)` and filters
  its queries by the signed-in user's id.

## Recurring: pay periods, paying early and edits

A *pay period* runs from one pay day to the next (a pay day on a weekend moves to the Friday before),
not by calendar month. The Recurring page shows what is due before the next pay day, lets you pay a bill
early (it logs today's transaction, moves the item on, and can be undone), and lets you edit an item
now or from the next pay period, with a history of changes. Savings accounts can also add part of their
balance to net available. All of this needs the one-time migration:

```bash
npm run db:migrate:local-recurring-edits    # local dev database
npm run db:migrate:remote-recurring-edits   # production database
```

"Add to net available" then takes either the whole balance (the All toggle) or everything above an
amount you choose to leave in the account. That needs one more migration, which converts existing settings:

```bash
npm run db:migrate:local-net-keep
npm run db:migrate:remote-net-keep
```

## 6. Savings accounts

Open `/savings` to create emergency, holiday, home deposit, retirement, or
general savings accounts. Each account supports a starting balance, target,
monthly contribution, and annual interest estimate. The page shows progress,
an estimated time to target, and a 12-month compound-interest projection.

Savings deposits and withdrawals are now entered from `/transactions`. Each
movement is logged in the transaction history and linked to its savings
account. Deleting a linked movement reverses its balance change.

Regular transactions are labeled `expense` or `income`; savings movements are
their own kind. (A separate "payment" type used to exist. It always counted as
spending, so migration 012 turned those into expenses.)

## Notes

- Accounts sign in with an email and a password; new accounts need the invite code
  (`SIGNUP_CODE`). Sessions are a random HttpOnly cookie token, kept in the database for 30 days.
- Recurring items no longer auto-post. Once due they stay on the Recurring page, marked overdue,
  until you pay them (Pay now logs the transaction and moves them on one period). Scheduled edits are
  applied by `processDueRecurring` in `functions/api/_recurring.ts`.
- All amounts are unitless — labeled "kr" in the UI, change `kr` in
  `src/lib/format.ts` (and the few labels in `src/app`) for a different currency.
- The Food tab's edited figures are saved on the account (`app_settings.food_overrides`, via
  `functions/api/food.ts`), so they follow you between devices. An existing database needs the column once:
  `npm run db:migrate:remote-food` (and `db:migrate:local-food` for local dev). Until then the tab still
  works from your budget's figures, but edits can't be saved.
