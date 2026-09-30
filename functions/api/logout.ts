import { Env, json, clearedSessionCookie } from "./_lib";

export const onRequestPost: PagesFunction<Env> = async () =>
  json({ ok: true }, 200, { "set-cookie": clearedSessionCookie() });
