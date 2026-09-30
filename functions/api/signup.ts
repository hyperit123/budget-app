import { Env, fail, json, hashCode, normalizeEmail, readBody, sessionCookie, signingSecret } from "./_lib";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!signingSecret(env)) return fail(500, "Server is missing SESSION_SECRET");

  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  const code = typeof body.access_code === "string" ? body.access_code : "";
  const invite = typeof body.signup_code === "string" ? body.signup_code : "";

  const required = String(env.SIGNUP_CODE || "");
  if (!required || invite !== required) return fail(403, "Wrong invite code");
  if (!email) return fail(400, "Enter a valid email");
  if (code.length < 6) return fail(400, "Access code must be at least 6 characters");

  const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: number }>();
  if (existing) return fail(409, "An account with that email already exists");

  const res = await env.DB.prepare("INSERT INTO users (email, access_code_hash) VALUES (?, ?)")
    .bind(email, await hashCode(code))
    .run();
  const userId = Number(res.meta.last_row_id);

  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO app_settings (user_id, payday_of_month) VALUES (?, 12)").bind(userId),
    env.DB.prepare(
      "INSERT OR IGNORE INTO net_carryover (user_id, carried_amount, last_processed_month) VALUES (?, 0, strftime('%Y-%m','now'))",
    ).bind(userId),
  ]);

  return json({ user: { id: userId, email } }, 200, {
    "set-cookie": await sessionCookie(userId, env),
  });
};
