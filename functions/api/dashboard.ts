import { authed, json } from "./_lib";
import { loadDashboard } from "./_dashboard";
import { processDueRecurring } from "./_recurring";

/** Everything the dashboard shows, in one round trip. ?month=YYYY-MM-01 picks the month. */
export const onRequestGet = authed(async ({ request, env }, userId) => {
  const requested = new URL(request.url).searchParams.get("month") ?? "";
  const monthStart = /^\d{4}-\d{2}-01$/.test(requested)
    ? requested
    : `${new Date().toISOString().slice(0, 7)}-01`;

  await processDueRecurring(env, userId);
  return json(await loadDashboard(env, userId, monthStart));
});
