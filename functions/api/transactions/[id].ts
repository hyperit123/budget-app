import { authed, fail, idParam, ok } from "../_lib";

export const onRequestDelete = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  const { DB } = ctx.env;

  const t = await DB.prepare(
    "SELECT amount, type, savings_account_id FROM transactions WHERE id = ? AND user_id = ?",
  )
    .bind(id, userId)
    .first<{ amount: number; type: string; savings_account_id: number | null }>();
  if (!t) return ok();

  const statements = [DB.prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?").bind(id, userId)];
  if (t.savings_account_id) {
    // Undo the movement: deleting a deposit takes the money back out, and vice versa.
    const change = t.type === "expense" ? -t.amount : t.amount;
    statements.unshift(
      DB.prepare("UPDATE savings_accounts SET balance = MAX(0, balance + ?) WHERE id = ? AND user_id = ?")
        .bind(change, t.savings_account_id, userId),
    );
  }
  await DB.batch(statements);
  return ok();
});
