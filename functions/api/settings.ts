import { authed, json, num, readBody } from "./_lib";

/** Body: { payday_of_month: 1..28 }. */
export const onRequestPut = authed(async ({ request, env }, userId) => {
  const payday = Math.min(28, Math.max(1, Math.round(num((await readBody(request)).payday_of_month)) || 12));
  await env.DB.prepare(
    `INSERT INTO app_settings (user_id, payday_of_month) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET payday_of_month = excluded.payday_of_month`,
  )
    .bind(userId, payday)
    .run();
  return json({ payday_of_month: payday });
});
