import { authed, categoriesFor, fail, json, oneOf, readBody, text } from "../_lib";

export const onRequestGet = authed(async ({ env }, userId) =>
  json({ categories: await categoriesFor(env, userId) }),
);

export const onRequestPost = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const name = text(body.name);
  const type = oneOf(body.type, ["expense", "income"] as const) ?? "expense";
  const color = /^#[0-9a-fA-F]{6}$/.test(text(body.color)) ? text(body.color) : "#2f9a80";
  if (!name) return fail(400, "Give the category a name");

  try {
    await env.DB.prepare("INSERT INTO categories (user_id, name, type, color) VALUES (?, ?, ?, ?)")
      .bind(userId, name, type, color)
      .run();
  } catch {
    return fail(409, "You already have a category with that name");
  }
  return json({ categories: await categoriesFor(env, userId) });
});
