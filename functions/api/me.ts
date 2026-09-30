import { Env, json, getUserId } from "./_lib";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const id = await getUserId(request, env);
  if (!id) return json({ user: null });
  const user = await env.DB.prepare("SELECT id, email FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: number; email: string }>();
  return json({ user: user ?? null });
};
