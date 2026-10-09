import {
  authed, categoriesFor, fail, isoDate, json, num, oneOf, readBody, resolveCategoryId, savingsNamesFor, text,
} from "../_lib";

const KINDS = ["expense", "payment", "income", "savings"] as const;

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 2000;

/**
 * The newest transactions, optionally narrowed with
 *   ?kind=expense|payment|income|savings   and/or   ?category=<id>|none
 * `?limit=` says how many to return (default 50); `hasMore` says whether there
 * are older ones, so the page can offer "load more". Also returns the
 * categories and savings accounts the forms and filters need.
 */
export const onRequestGet = authed(async ({ request, env }, userId) => {
  const params = new URL(request.url).searchParams;
  const kind = oneOf(params.get("kind"), KINDS);
  const category = params.get("category");
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.floor(Number(params.get("limit"))) || DEFAULT_LIMIT));

  const where = ["t.user_id = ?"];
  const binds: (string | number)[] = [userId];
  if (kind) {
    where.push("t.transaction_kind = ?");
    binds.push(kind);
  }
  if (category === "none") {
    where.push("t.category_id IS NULL");
  } else if (category && Number.isInteger(Number(category))) {
    where.push("t.category_id = ?");
    binds.push(Number(category));
  }

  const [transactions, categories, savings] = await Promise.all([
    env.DB.prepare(
      `SELECT t.id, t.amount, t.description, t.type, t.transaction_kind, t.date, t.savings_account_id,
              c.name AS category_name, c.color AS category_color
         FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
        WHERE ${where.join(" AND ")}
        ORDER BY t.date DESC, t.id DESC LIMIT ?`,
    )
      // One extra row tells us whether anything older is left.
      .bind(...binds, limit + 1)
      .all(),
    categoriesFor(env, userId),
    savingsNamesFor(env, userId),
  ]);
  const rows = transactions.results ?? [];
  return json({ transactions: rows.slice(0, limit), hasMore: rows.length > limit, categories, savings });
});

export const onRequestPost = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const amount = num(body.amount);
  const kind = oneOf(body.transaction_kind, ["expense", "payment", "income"] as const);
  if (!kind) return fail(400, "Pick a transaction type");
  if (amount <= 0) return fail(400, "Enter an amount above zero");

  const categoryId = await resolveCategoryId(env, num(body.category_id), userId);

  await env.DB.prepare(
    `INSERT INTO transactions (user_id, amount, description, category_id, transaction_kind, type, date)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(userId, amount, text(body.description), categoryId, kind, kind === "income" ? "income" : "expense", isoDate(body.date))
    .run();
  return json({ ok: true });
});
