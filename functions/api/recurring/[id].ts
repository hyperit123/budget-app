import { authed, fail, idParam, num, ok, readBody, text } from "../_lib";
import { dueDayOf, moveDueDay, moveToPayday, nextOccurrence, paydayFor } from "../_recurring";

export const onRequestDelete = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("DELETE FROM recurring_changes WHERE recurring_id = ? AND user_id = ?").bind(id, userId),
    ctx.env.DB.prepare("DELETE FROM recurring WHERE id = ? AND user_id = ?").bind(id, userId),
  ]);
  return ok();
});

/** Pause or resume ({ active: boolean }), or drop the scheduled edit ({ cancel_pending: true }). */
export const onRequestPatch = authed(async (ctx, userId) => {
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");
  const body = await readBody(ctx.request);

  if (body.cancel_pending) {
    await ctx.env.DB.prepare(
      "DELETE FROM recurring_changes WHERE recurring_id = ? AND user_id = ? AND applied_at IS NULL",
    )
      .bind(id, userId)
      .run();
    return ok();
  }

  if (!body.active) {
    await ctx.env.DB.prepare("UPDATE recurring SET active = 0 WHERE id = ? AND user_id = ?").bind(id, userId).run();
    return ok();
  }

  // Occurrences that fell due while it was paused stay skipped, rather than all posting at once.
  const item = await ctx.env.DB.prepare(
    "SELECT frequency, next_due, due_on_payday FROM recurring WHERE id = ? AND user_id = ?",
  )
    .bind(id, userId)
    .first<{ frequency: string; next_due: string; due_on_payday: number }>();
  if (!item) return fail(404, "Item not found");
  const today = new Date().toISOString().slice(0, 10);
  const payday = await paydayFor(ctx.env, userId);
  let nextDue = item.next_due;
  while (nextDue <= today) nextDue = nextOccurrence(item, nextDue, payday);
  await ctx.env.DB.prepare("UPDATE recurring SET active = 1, next_due = ? WHERE id = ? AND user_id = ?")
    .bind(nextDue, id, userId)
    .run();
  return ok();
});

/**
 * Edit an item. Body: { description, amount, due_day?, effective_from? }
 * (due_day: 0 = pay day, 1-31 = day of month; monthly items only).
 * Without a future effective_from the change applies now; with one (the next pay
 * day) it is scheduled and takes over when that date arrives. Either way it is
 * kept as a row in recurring_changes, which is the item's history.
 */
export const onRequestPut = authed(async (ctx, userId) => {
  const { DB } = ctx.env;
  const id = idParam(ctx);
  if (!id) return fail(400, "Bad id");

  const body = await readBody(ctx.request);
  const amount = num(body.amount);
  if (amount <= 0) return fail(400, "Enter an amount above zero");
  const description = text(body.description);

  const item = await DB.prepare(
    "SELECT amount, description, frequency, next_due, due_on_payday FROM recurring WHERE id = ? AND user_id = ?",
  )
    .bind(id, userId)
    .first<{ amount: number; description: string | null; frequency: string; next_due: string; due_on_payday: number }>();
  if (!item) return fail(404, "Item not found");

  const today = new Date().toISOString().slice(0, 10);
  const day = Math.round(num(body.due_day));
  const wanted = body.due_day === "" || body.due_day == null ? null : day;
  const dueDay = item.frequency === "monthly" && wanted !== null && wanted >= 0 && wanted <= 31 ? wanted : null;
  const currentDay = dueDayOf(item, item.next_due);
  const from = typeof body.effective_from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effective_from)
    ? body.effective_from
    : today;

  if (from > today) {
    // One scheduled edit at a time: a new one replaces the old.
    await DB.batch([
      DB.prepare("DELETE FROM recurring_changes WHERE recurring_id = ? AND user_id = ? AND applied_at IS NULL")
        .bind(id, userId),
      DB.prepare(
        `INSERT INTO recurring_changes (user_id, recurring_id, effective_from, amount, description, due_day)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(userId, id, from, amount, description, dueDay),
    ]);
    return ok();
  }

  const payday = await paydayFor(ctx.env, userId);
  const sameDay = dueDay === null || dueDay === currentDay;
  const onPayday = dueDay === null ? item.due_on_payday : dueDay === 0 ? 1 : 0;
  const nextDue = sameDay
    ? item.next_due
    : dueDay === 0
      ? moveToPayday(item.next_due, payday, today)
      : moveDueDay(item.next_due, dueDay!, today);
  const changed =
    amount !== item.amount || description !== (item.description ?? "") || nextDue !== item.next_due || !sameDay;
  if (!changed) return ok();

  await DB.batch([
    DB.prepare(
      "UPDATE recurring SET amount = ?, description = ?, next_due = ?, due_on_payday = ? WHERE id = ? AND user_id = ?",
    ).bind(amount, description, nextDue, onPayday, id, userId),
    DB.prepare(
      `INSERT INTO recurring_changes
         (user_id, recurring_id, effective_from, amount, description, due_day,
          old_amount, old_description, old_due_day, applied_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(userId, id, today, amount, description, dueDay, item.amount, item.description, currentDay, today),
  ]);
  return ok();
});
