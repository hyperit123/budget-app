import { Env, json, clearedSessionCookie, endSession } from "./_lib";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  await endSession(request, env);
  return json({ ok: true }, 200, { "set-cookie": clearedSessionCookie() });
};
