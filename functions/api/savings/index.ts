import { authed, fail, json, num, oneOf, readBody, text } from "../_lib";

const TYPES = ["emergency", "holiday", "home", "retirement", "general"] as const;

export const onRequestGet = authed(async ({ env }, userId) => {
  const { results } = await env.DB.prepare(
    `SELECT id, name, type, balance, target, monthly_contribution, interest_rate,
            affordability_visible, include_in_net, add_to_net, add_to_net_all, add_to_net_keep
       FROM savings_accounts WHERE user_id = ? ORDER BY type, name`,
  )
    .bind(userId)
    .all();
  return json({ accounts: results ?? [] });
});

export const onRequestPost = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const name = text(body.name);
  if (!name) return fail(400, "Give the account a name");
  const atLeastZero = (v: unknown) => Math.max(0, num(v));

  await env.DB.prepare(
    `INSERT INTO savings_accounts (user_id, name, type, balance, target, monthly_contribution, interest_rate)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      userId,
      name,
      oneOf(body.type, TYPES) ?? "general",
      atLeastZero(body.balance),
      atLeastZero(body.target),
      atLeastZero(body.monthly_contribution),
      atLeastZero(body.interest_rate),
    )
    .run();
  return json({ ok: true });
});
