import { authed, fail, isoDate, num, oneOf, ok, readBody, text } from "../_lib";
import { initialSchedule } from "../_recurring";

/** A recurring transfer into or out of a savings account. */
export const onRequestPost = authed(async ({ request, env }, userId) => {
  const body = await readBody(request);
  const amount = num(body.amount);
  const accountId = num(body.savings_account_id);
  const direction = oneOf(body.direction, ["deposit", "withdraw"] as const) ?? "deposit";
  const frequency = oneOf(body.frequency, ["weekly", "monthly", "yearly"] as const);
  if (amount <= 0 || !accountId) return fail(400, "Pick an account and enter an amount");
  if (!frequency) return fail(400, "Pick a frequency");

  const account = await env.DB.prepare("SELECT name FROM savings_accounts WHERE id = ? AND user_id = ?")
    .bind(accountId, userId)
    .first<{ name: string }>();
  if (!account) return fail(404, "Savings account not found");

  const withdrawal = direction === "withdraw";
  const s = initialSchedule(isoDate(body.next_due), frequency, body.avoid_weekends);
  await env.DB.prepare(
    `INSERT INTO recurring
      (user_id, amount, description, category_id, type, frequency, next_due, savings_account_id, savings_direction,
       avoid_weekends, due_day)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      userId,
      amount,
      text(body.description) || `${withdrawal ? "Withdrawal from" : "Deposit to"} ${account.name}`,
      withdrawal ? "income" : "expense",
      frequency,
      s.nextDue,
      accountId,
      direction,
      s.avoid,
      s.dueDay,
    )
    .run();
  return ok();
});
