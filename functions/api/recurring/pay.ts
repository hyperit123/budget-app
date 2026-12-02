import { authed, fail, num, ok, readBody } from "../_lib";
import { nextOccurrence, paydayFor } from "../_recurring";

/**
 * Pay an item now instead of waiting for its due date. Body: { id, charged_to?: -1 | 0 | 1 }
 * (which pay it counts against: last, this or next). Logs today's transaction, moves the item on
 * to its following occurrence so it isn't posted twice, and remembers it so it can be undone.
 */
export const onRequestPost = authed(async ({ request, env }, userId) => {
  const { DB } = env;
  const body = await readBody(request);
  const id = Math.round(num(body.id));
  const chargedTo = [-1, 0, 1].includes(num(body.charged_to)) ? num(body.charged_to) : 0;

  const item = await DB.prepare(
    `SELECT id, amount, description, category_id, type, frequency, next_due, due_on_payday,
            avoid_weekends, due_day, savings_account_id, savings_direction
       FROM recurring WHERE id = ? AND user_id = ?`,
  )
    .bind(id, userId)
    .first<{
      id: number; amount: number; description: string | null; category_id: number | null;
      type: "income" | "expense"; frequency: string; next_due: string; due_on_payday: number;
      avoid_weekends: number; due_day: number | null;
      savings_account_id: number | null; savings_direction: "deposit" | "withdraw" | null;
    }>();
  if (!item) return fail(404, "Item not found");

  const today = new Date().toISOString().slice(0, 10);
  const next = nextOccurrence(item, item.next_due, await paydayFor(env, userId));
  const statements: D1PreparedStatement[] = [];

  if (item.savings_account_id) {
    const withdrawal = item.savings_direction === "withdraw";
    const account = await DB.prepare("SELECT balance FROM savings_accounts WHERE id = ? AND user_id = ?")
      .bind(item.savings_account_id, userId)
      .first<{ balance: number }>();
    if (!account) return fail(400, "That savings account is gone");
    if (withdrawal && account.balance < item.amount) return fail(400, "Not enough in that savings account");
    statements.push(
      DB.prepare("UPDATE savings_accounts SET balance = balance + ? WHERE id = ? AND user_id = ?")
        .bind(withdrawal ? -item.amount : item.amount, item.savings_account_id, userId),
      DB.prepare(
        `INSERT INTO transactions
           (user_id, amount, description, category_id, savings_account_id, transaction_kind, type, date)
         VALUES (?, ?, ?, NULL, ?, 'savings', ?, ?)`,
      ).bind(userId, item.amount, item.description, item.savings_account_id, item.type, today),
    );
  } else {
    statements.push(
      DB.prepare(
        "INSERT INTO transactions (user_id, amount, description, category_id, type, date) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(userId, item.amount, item.description, item.category_id, item.type, today),
    );
  }
  statements.push(
    DB.prepare(
      `INSERT INTO recurring_posts (user_id, recurring_id, transaction_id, occurrence, kind, charged_to, prev_next_due)
       VALUES (?, ?, last_insert_rowid(), ?, 'early', ?, ?)`,
    ).bind(userId, item.id, item.next_due, chargedTo, item.next_due),
    // Guarded on the old next_due, so a double tap can't pay the same occurrence twice.
    DB.prepare("UPDATE recurring SET next_due = ? WHERE id = ? AND user_id = ? AND next_due = ?")
      .bind(next, item.id, userId, item.next_due),
  );
  await DB.batch(statements);
  return ok();
});

/**
 * Undo a payment. Body: { post_id }. Takes the transaction back out and, for an early payment, restores the
 * due date. An automatic post has no earlier date to go back to, so that occurrence is just skipped.
 */
export const onRequestDelete = authed(async ({ request, env }, userId) => {
  const { DB } = env;
  const postId = Math.round(num((await readBody(request)).post_id));

  const post = await DB.prepare(
    `SELECT p.id, p.recurring_id, p.transaction_id, p.prev_next_due, t.amount, t.type, t.savings_account_id
       FROM recurring_posts p JOIN transactions t ON t.id = p.transaction_id
      WHERE p.id = ? AND p.user_id = ?`,
  )
    .bind(postId, userId)
    .first<{
      id: number; recurring_id: number; transaction_id: number; prev_next_due: string | null;
      amount: number; type: string; savings_account_id: number | null;
    }>();
  if (!post) return ok();

  const statements: D1PreparedStatement[] = [];
  if (post.savings_account_id) {
    // Same reversal as deleting the transaction: a deposit comes back out, a withdrawal goes back in.
    const change = post.type === "expense" ? -post.amount : post.amount;
    statements.push(
      DB.prepare("UPDATE savings_accounts SET balance = MAX(0, balance + ?) WHERE id = ? AND user_id = ?")
        .bind(change, post.savings_account_id, userId),
    );
  }
  if (post.prev_next_due) {
    statements.push(
      DB.prepare("UPDATE recurring SET next_due = ? WHERE id = ? AND user_id = ?")
        .bind(post.prev_next_due, post.recurring_id, userId),
    );
  }
  statements.push(
    DB.prepare("DELETE FROM recurring_posts WHERE id = ? AND user_id = ?").bind(post.id, userId),
    DB.prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?").bind(post.transaction_id, userId),
  );
  await DB.batch(statements);
  return ok();
});
