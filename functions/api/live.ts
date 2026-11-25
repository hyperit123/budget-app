import { buildContent, type LastExpense } from "../../src/lib/liveContent";
import { authed, json } from "./_lib";
import { loadDashboard } from "./_dashboard";
import { processDueRecurring } from "./_recurring";

/**
 * The live notification's text: GET /api/live?today=YYYY-MM-DD&show=last,daily,days,net
 * `today` is the phone's date; `show` picks the lines. Used by the app and by the service
 * worker when it refreshes the notification in the background.
 */
export const onRequestGet = authed(async ({ request, env }, userId) => {
  const params = new URL(request.url).searchParams;
  const requested = params.get("today") ?? "";
  const today = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : new Date().toISOString().slice(0, 10);
  const show = new Set((params.get("show") ?? "last,daily,days").split(","));

  // Recurring items due today post now, as they would on opening the dashboard.
  await processDueRecurring(env, userId);
  const [totals, last] = await Promise.all([
    loadDashboard(env, userId, `${today.slice(0, 7)}-01`),
    env.DB.prepare(
      `SELECT t.amount, t.description, t.date, c.name AS category_name
         FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.user_id = ? AND t.transaction_kind = 'expense'
        ORDER BY t.date DESC, t.id DESC LIMIT 1`,
    )
      .bind(userId)
      .first<LastExpense>(),
  ]);

  return json(
    buildContent(
      totals,
      last,
      { last: show.has("last"), daily: show.has("daily"), days: show.has("days"), net: show.has("net") },
      today,
    ),
  );
});
