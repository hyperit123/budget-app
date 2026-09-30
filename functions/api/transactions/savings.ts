import { authed, fail, isoDate, num, oneOf, ok, readBody, text } from "../_lib";

/** A deposit to / withdrawal from a savings account, logged as a transaction. */
export const onRequestPost = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const accountId = num(body.savings_account_id);
  const amount = num(body.amount);
  const direction = oneOf(body.direction, ["deposit", "withdraw"] as const) ?? "deposit";
  if (!accountId || amount <= 0) return fail(400, "Pick an account and enter an amount");

  const account = await env.DB.prepare(
    "SELECT id, balance, name FROM savings_accounts WHERE id = ? AND user_id = ?",
  )
    .bind(accountId, userId)
    .first<{ id: number; balance: number; name: string }>();
  if (!account) return fail(404, "Savings account not found");

  const withdrawal = direction === "withdraw";
  if (withdrawal && account.balance < amount) return fail(400, "Not enough in that account");

  // One batch: either the balance moves and the transaction is logged, or neither happens.
  await env.DB.batch([
    env.DB.prepare("UPDATE savings_accounts SET balance = balance + ? WHERE id = ? AND user_id = ?")
      .bind(withdrawal ? -amount : amount, accountId, userId),
    env.DB.prepare(
      `INSERT INTO transactions
        (user_id, amount, description, category_id, savings_account_id, transaction_kind, type, date)
       VALUES (?, ?, ?, NULL, ?, 'savings', ?, ?)`,
    ).bind(
      userId,
      amount,
      text(body.description) || `${withdrawal ? "Withdrawal from" : "Deposit to"} ${account.name}`,
      accountId,
      withdrawal ? "income" : "expense",
      isoDate(body.date),
    ),
  ]);
  return ok();
});
