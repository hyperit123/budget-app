import { authed, clearedSessionCookie, fail, hashCode, json, readBody } from "./_lib";

/** Profile plus how many transactions are old enough to prune. */
export const onRequestGet = authed(async ({ env }, userId) => {
  const user = await env.DB.prepare("SELECT email, created_at FROM users WHERE id = ?")
    .bind(userId)
    .first<{ email: string; created_at: string }>();
  if (!user) return fail(401, "Not signed in");

  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 6);

  const counts = await env.DB.prepare(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN date < ? AND savings_account_id IS NULL THEN 1 ELSE 0 END), 0) AS old
       FROM transactions WHERE user_id = ?`,
  )
    .bind(cutoff.toISOString().slice(0, 10), userId)
    .first<{ total: number; old: number }>();

  return json({ ...user, total: counts?.total ?? 0, old: counts?.old ?? 0 });
});

/** Deletes the account and everything it owns. Needs the account's own access code. */
export const onRequestDelete = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const code = typeof body.access_code === "string" ? body.access_code : "";

  const user = await env.DB.prepare("SELECT access_code_hash FROM users WHERE id = ?")
    .bind(userId)
    .first<{ access_code_hash: string }>();
  if (!user || user.access_code_hash !== (await hashCode(code))) {
    return fail(403, "Wrong access code, account not deleted");
  }

  // Shared categories (user_id IS NULL) are left alone. Children go before
  // parents so foreign keys never trip.
  await env.DB.batch([
    ...["sessions", "recurring_posts", "transactions", "recurring_changes", "recurring", "savings_accounts", "categories", "app_settings", "net_carryover"].map(
      (table) => env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ?`).bind(userId),
    ),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);

  return json({ ok: true }, 200, { "set-cookie": clearedSessionCookie() });
});
