import {
  authed, categoriesFor, fail, isoDate, json, num, oneOf, readBody, resolveCategoryId, savingsNamesFor, text,
} from "../_lib";

const FREQUENCIES = ["weekly", "monthly", "yearly"] as const;

export const onRequestGet = authed(async ({ env }, userId) => {
  const [items, categories, savings] = await Promise.all([
    env.DB.prepare(
      `SELECT r.id, r.amount, r.description, r.type, r.frequency, r.next_due, r.active,
              r.savings_direction, c.name AS category_name, c.color AS category_color, s.name AS savings_name
         FROM recurring r
         LEFT JOIN categories c ON c.id = r.category_id
         LEFT JOIN savings_accounts s ON s.id = r.savings_account_id
        WHERE r.user_id = ?
        ORDER BY r.next_due ASC`,
    )
      .bind(userId)
      .all(),
    categoriesFor(env, userId),
    savingsNamesFor(env, userId),
  ]);
  return json({ items: items.results ?? [], categories, savings });
});

export const onRequestPost = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const amount = num(body.amount);
  const frequency = oneOf(body.frequency, FREQUENCIES);
  const type = oneOf(body.type, ["expense", "income"] as const) ?? "expense";
  if (amount <= 0) return fail(400, "Enter an amount above zero");
  if (!frequency) return fail(400, "Pick a frequency");

  const categoryId = await resolveCategoryId(env, num(body.category_id), userId);
  await env.DB.prepare(
    `INSERT INTO recurring (user_id, amount, description, category_id, type, frequency, next_due)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(userId, amount, text(body.description), categoryId, type, frequency, isoDate(body.next_due))
    .run();
  return json({ ok: true });
});
