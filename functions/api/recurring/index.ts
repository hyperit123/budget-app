import {
  authed, categoriesFor, fail, isoDate, json, num, oneOf, readBody, resolveCategoryId, savingsNamesFor, text,
} from "../_lib";
import { initialSchedule } from "../_recurring";

const FREQUENCIES = ["weekly", "monthly", "yearly"] as const;

export const onRequestGet = authed(async ({ env }, userId) => {
  const [items, categories, savings, payday, changes, posts] = await Promise.all([
    env.DB.prepare(
      `SELECT r.id, r.amount, r.description, r.type, r.frequency, r.next_due, r.active, r.due_on_payday, r.avoid_weekends, r.due_day,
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
    env.DB.prepare("SELECT payday_of_month FROM app_settings WHERE user_id = ?")
      .bind(userId)
      .first<{ payday_of_month: number }>(),
    // Scheduled edits and the history of applied ones, newest first.
    env.DB.prepare(
      `SELECT id, recurring_id, effective_from, amount, description, due_day, old_amount, old_description, old_due_day, applied_at
         FROM recurring_changes WHERE user_id = ? ORDER BY id DESC LIMIT 300`,
    )
      .bind(userId)
      .all(),
    // What became a transaction lately: shows as paid / logged within its pay period.
    env.DB.prepare(
      `SELECT p.id, p.recurring_id, p.occurrence, p.kind, p.charged_to, p.created_at,
              t.amount, t.description, t.type, t.savings_account_id,
              c.name AS category_name, c.color AS category_color, s.name AS savings_name
         FROM recurring_posts p
         JOIN transactions t ON t.id = p.transaction_id
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN savings_accounts s ON s.id = t.savings_account_id
        WHERE p.user_id = ? AND p.occurrence >= date('now', '-70 days')
        ORDER BY p.occurrence DESC, p.id DESC`,
    )
      .bind(userId)
      .all(),
  ]);
  return json({
    items: items.results ?? [],
    categories,
    savings,
    payday: payday?.payday_of_month ?? 12,
    changes: changes.results ?? [],
    posts: posts.results ?? [],
  });
});

export const onRequestPost = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const amount = num(body.amount);
  const frequency = oneOf(body.frequency, FREQUENCIES);
  const type = oneOf(body.type, ["expense", "income"] as const) ?? "expense";
  if (amount <= 0) return fail(400, "Enter an amount above zero");
  if (!frequency) return fail(400, "Pick a frequency");

  const categoryId = await resolveCategoryId(env, num(body.category_id), userId);
  const s = initialSchedule(isoDate(body.next_due), frequency, body.avoid_weekends);
  await env.DB.prepare(
    `INSERT INTO recurring (user_id, amount, description, category_id, type, frequency, next_due, avoid_weekends, due_day)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(userId, amount, text(body.description), categoryId, type, frequency, s.nextDue, s.avoid, s.dueDay)
    .run();
  return json({ ok: true });
});
