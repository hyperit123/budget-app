import { authed, json } from "./_lib";
import { processDueRecurring } from "./_recurring";

interface Total {
  type: "income" | "expense";
  total: number;
}

/** Everything the dashboard shows, in one round trip. ?month=YYYY-MM-01 picks the month. */
export const onRequestGet = authed(async ({ request, env }, userId) => {
  const requested = new URL(request.url).searchParams.get("month") ?? "";
  const monthStart = /^\d{4}-\d{2}-01$/.test(requested)
    ? requested
    : `${new Date().toISOString().slice(0, 7)}-01`;

  await processDueRecurring(env, userId);

  const { DB } = env;
  const totals = (savingsLinked: boolean) =>
    DB.prepare(
      `SELECT type, COALESCE(SUM(amount), 0) AS total FROM transactions
        WHERE user_id = ? AND date >= ? AND savings_account_id IS ${savingsLinked ? "NOT " : ""}NULL
        GROUP BY type`,
    )
      .bind(userId, monthStart)
      .all<Total>();

  const [spending, savingsMoves, byCategory, monthly, fromSavings, payday] = await Promise.all([
    totals(false),
    totals(true),
    DB.prepare(
      `SELECT c.name AS name, c.color AS color, COALESCE(SUM(t.amount), 0) AS value
         FROM transactions t JOIN categories c ON c.id = t.category_id
        WHERE t.user_id = ? AND t.type = 'expense' AND t.date >= ?
        GROUP BY c.id ORDER BY value DESC`,
    )
      .bind(userId, monthStart)
      .all(),
    // Same rule as the cards above: savings deposits and withdrawals are not income or spending.
    // Starts at the first of the month five months back, so every bar is a whole month.
    DB.prepare(
      `SELECT strftime('%Y-%m', date) AS month,
              SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) AS income,
              SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS expense
         FROM transactions
        WHERE user_id = ? AND savings_account_id IS NULL AND date >= date('now', 'start of month', '-5 months')
        GROUP BY month ORDER BY month ASC`,
    )
      .bind(userId)
      .all(),
    // What each account adds to net available: all of it, or everything above what the user keeps in it.
    DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN add_to_net_all = 1 THEN balance ELSE MAX(0, balance - add_to_net_keep) END), 0) AS total
         FROM savings_accounts WHERE user_id = ? AND add_to_net = 1`,
    )
      .bind(userId)
      .first<{ total: number }>(),
    DB.prepare("SELECT payday_of_month FROM app_settings WHERE user_id = ?")
      .bind(userId)
      .first<{ payday_of_month: number }>(),
  ]);

  const sum = (rows: Total[] | undefined, type: Total["type"]) =>
    (rows ?? []).find((r) => r.type === type)?.total ?? 0;

  return json({
    income: sum(spending.results, "income"),
    expense: sum(spending.results, "expense"),
    savingsDeposits: sum(savingsMoves.results, "expense"),
    savingsWithdrawals: sum(savingsMoves.results, "income"),
    fromSavings: fromSavings?.total ?? 0,
    payday: payday?.payday_of_month ?? 12,
    byCategory: byCategory.results ?? [],
    monthly: monthly.results ?? [],
  });
});
