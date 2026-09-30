import { authed, num, ok, readBody } from "../_lib";

/**
 * Deletes the caller's transactions older than `months` months. Savings-movement
 * rows are kept: removing them would orphan an account's history without
 * changing its stored balance.
 */
export const onRequestPost = authed(async ({ request, env }, userId) => {
  const months = Math.min(120, Math.max(1, Math.round(num((await readBody(request)).months)) || 6));
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);

  await env.DB.prepare("DELETE FROM transactions WHERE user_id = ? AND date < ? AND savings_account_id IS NULL")
    .bind(userId, cutoff.toISOString().slice(0, 10))
    .run();
  return ok();
});
