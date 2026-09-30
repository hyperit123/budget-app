import { Env, fail, json, hashCode, normalizeEmail, readBody, sessionCookie, signingSecret } from "./_lib";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!signingSecret(env)) return fail(500, "Server is missing SESSION_SECRET");

  const body = await readBody(request);
  const email = normalizeEmail(body.email);
  const code = typeof body.access_code === "string" ? body.access_code : "";
  if (!email || !code) return fail(400, "Enter your email and access code");

  const user = await env.DB.prepare("SELECT id, email, access_code_hash FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: number; email: string; access_code_hash: string }>();

  if (!user || user.access_code_hash !== (await hashCode(code))) {
    return fail(401, "Wrong email or access code");
  }

  return json({ user: { id: user.id, email: user.email } }, 200, {
    "set-cookie": await sessionCookie(user.id, env),
  });
};
