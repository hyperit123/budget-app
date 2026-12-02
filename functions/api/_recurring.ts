import type { Env } from "./_lib";

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Advance a YYYY-MM-DD date by one period. */
export function advance(dateStr: string, frequency: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (frequency === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  else if (frequency === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return iso(d);
}

/**
 * The day pay lands in a month: the pay day itself, or the Friday before when it
 * falls on a weekend. `month` may run past 11 or below 0.
 */
export function payDateFor(year: number, month: number, payday: number): string {
  const d = new Date(Date.UTC(year, month, payday));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return iso(d);
}

/** The first pay date strictly after a date. */
export function nextPayDate(after: string, payday: number): string {
  const d = new Date(`${after}T00:00:00Z`);
  for (let month = d.getUTCMonth(); ; month++) {
    const candidate = payDateFor(d.getUTCFullYear(), month, payday);
    if (candidate > after) return candidate;
  }
}

/** How a recurring item is scheduled. avoid_weekends/due_day are optional for callers that don't read them. */
export interface Schedule {
  frequency: string;
  due_on_payday: number;
  avoid_weekends?: number;
  due_day?: number | null;
}

/** True when the item moves weekend occurrences to the Friday before (monthly or yearly, not on pay day). */
export const avoidsWeekends = (item: Schedule): item is Schedule & { due_day: number } =>
  !!item.avoid_weekends && !!item.due_day && !item.due_on_payday && item.frequency !== "weekly";

/** The date itself, or the Friday before when it falls on a Saturday or Sunday. */
export function weekdayOnOrBefore(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return iso(d);
}

/** `day` in the given month, clamped to the month's length. `month` may run past 11. */
function dayIn(year: number, month: number, day: number): string {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(year, month, Math.min(day, lastDay))));
}

/**
 * The date an occurrence was really meant for, before it was moved off a weekend:
 * the date anchored on `day` that lands on `actual` once moved (at most two days later).
 */
export function nominalDue(actual: string, day: number): string {
  const d = new Date(`${actual}T00:00:00Z`);
  for (let ahead = 0; ahead <= 2; ahead++) {
    const c = new Date(d);
    c.setUTCDate(c.getUTCDate() + ahead);
    const candidate = dayIn(c.getUTCFullYear(), c.getUTCMonth(), day);
    if (candidate === iso(c) && weekdayOnOrBefore(candidate) === actual) return candidate;
  }
  return actual;
}

/** The occurrence after `from`: the next pay date for a "due on pay day" item, else one period on. */
export function nextOccurrence(item: Schedule, from: string, payday: number): string {
  if (item.due_on_payday && item.frequency === "monthly") return nextPayDate(from, payday);
  if (avoidsWeekends(item)) {
    // Step on from the real date, not the moved one, so the item doesn't drift to Fridays.
    const n = new Date(`${nominalDue(from, item.due_day)}T00:00:00Z`);
    const next =
      item.frequency === "yearly"
        ? dayIn(n.getUTCFullYear() + 1, n.getUTCMonth(), item.due_day)
        : dayIn(n.getUTCFullYear(), n.getUTCMonth() + 1, item.due_day);
    return weekdayOnOrBefore(next);
  }
  return advance(from, item.frequency);
}

/** The same month with a different day of month (clamped to the month's length). */
export function withDay(dateStr: string, day: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return iso(d);
}

/**
 * Moves a monthly item to a new day of month. An occurrence that was still ahead
 * must not slip into the past (it would post at once), so it moves a month on.
 */
export function moveDueDay(nextDue: string, day: number, today: string): string {
  const moved = withDay(nextDue, day);
  return moved <= today && nextDue > today ? withDay(advance(moved, "monthly"), day) : moved;
}

/** Same idea for "due on pay day". */
export function moveToPayday(nextDue: string, payday: number, today: string): string {
  const d = new Date(`${nextDue}T00:00:00Z`);
  const moved = payDateFor(d.getUTCFullYear(), d.getUTCMonth(), payday);
  return moved <= today && nextDue > today ? nextPayDate(moved, payday) : moved;
}

/**
 * Moves a monthly item to a fixed day of month. An item that avoids weekends is moved from its
 * real date and then off the weekend; it keeps the new day as its anchor.
 */
export function moveToDay(item: Schedule, nextDue: string, day: number, today: string) {
  if (!item.avoid_weekends || item.frequency === "weekly") return { nextDue: moveDueDay(nextDue, day, today), dueDay: item.due_day ?? null };
  const from = avoidsWeekends(item) ? nominalDue(nextDue, item.due_day) : nextDue;
  let moved = moveDueDay(from, day, today);
  if (weekdayOnOrBefore(moved) <= today && nextDue > today) moved = withDay(advance(moved, "monthly"), day);
  return { nextDue: weekdayOnOrBefore(moved), dueDay: day };
}

/**
 * Turns weekend avoidance on or off. On: the current date becomes the anchor and moves
 * off a weekend. Off: the item goes back to its real date. Weekly items never avoid weekends;
 * a pay-day item only keeps the setting for when it moves to a fixed day.
 */
export function setAvoidWeekends(item: Schedule & { next_due: string }, on: boolean) {
  if (item.frequency === "weekly") return { nextDue: item.next_due, avoid: 0, dueDay: null };
  if (item.due_on_payday) return { nextDue: item.next_due, avoid: Number(on), dueDay: null };
  if (on === !!item.avoid_weekends) return { nextDue: item.next_due, avoid: Number(on), dueDay: on ? item.due_day ?? null : null };
  if (on) return { nextDue: weekdayOnOrBefore(item.next_due), avoid: 1, dueDay: Number(item.next_due.slice(8, 10)) };
  return { nextDue: avoidsWeekends(item) ? nominalDue(item.next_due, item.due_day) : item.next_due, avoid: 0, dueDay: null };
}

/** Schedule for a new item: with avoid weekends, the chosen date is the anchor and moves off a weekend. */
export function initialSchedule(nextDue: string, frequency: string, avoid: unknown) {
  const on = (avoid === true || avoid === "1" || avoid === "on" || avoid === 1) && frequency !== "weekly";
  return on
    ? { nextDue: weekdayOnOrBefore(nextDue), avoid: 1, dueDay: Number(nextDue.slice(8, 10)) }
    : { nextDue, avoid: 0, dueDay: null };
}

/** How a monthly item is anchored: 0 = pay day, 1-31 = day of month, null = not monthly. */
export function dueDayOf(item: Schedule, nextDue: string): number | null {
  if (item.frequency !== "monthly") return null;
  if (item.due_on_payday) return 0;
  return avoidsWeekends(item) ? item.due_day : Number(nextDue.slice(8, 10));
}

export async function paydayFor(env: Env, userId: number): Promise<number> {
  const row = await env.DB.prepare("SELECT payday_of_month FROM app_settings WHERE user_id = ?")
    .bind(userId)
    .first<{ payday_of_month: number }>();
  return row?.payday_of_month ?? 12;
}

interface PendingChange {
  id: number;
  recurring_id: number;
  effective_from: string;
  amount: number;
  description: string | null;
  due_day: number | null;
}

interface DueRow {
  id: number;
  amount: number;
  description: string | null;
  frequency: string;
  next_due: string;
  due_on_payday: number;
  avoid_weekends: number;
  due_day: number | null;
}

/**
 * Puts scheduled edits into effect once their date arrives.
 *
 * It does NOT post anything: an item that comes due stays on the Recurring page, flagged as
 * overdue, until it is paid by hand (Pay now). Paying logs the transaction and moves next_due
 * on by one period, so several missed periods are paid one at a time.
 *
 * An edit takes effect for the first unpaid occurrence on or after its date, so an overdue
 * occurrence that came before the edit keeps its old amount until it has been paid.
 */
export async function processDueRecurring(env: Env, userId: number): Promise<void> {
  const { DB } = env;
  const today = iso(new Date());
  const payday = await paydayFor(env, userId);

  const { results: changeRows } = await DB.prepare(
    `SELECT id, recurring_id, effective_from, amount, description, due_day
       FROM recurring_changes
      WHERE user_id = ? AND applied_at IS NULL AND effective_from <= ?
      ORDER BY effective_from, id`,
  )
    .bind(userId, today)
    .all<PendingChange>();
  if (!changeRows || changeRows.length === 0) return;

  const { results } = await DB.prepare(
    `SELECT id, amount, description, frequency, next_due, due_on_payday, avoid_weekends, due_day
       FROM recurring
      WHERE user_id = ? AND active = 1
        AND id IN (SELECT recurring_id FROM recurring_changes
                    WHERE user_id = ? AND applied_at IS NULL AND effective_from <= ?)`,
  )
    .bind(userId, userId, today)
    .all<DueRow>();

  for (const r of results ?? []) {
    const statements: D1PreparedStatement[] = [];
    let nextDue = r.next_due;
    let onPayday = r.due_on_payday;
    let anchor = r.due_day;
    let { amount, description } = r;
    const changes = changeRows.filter((c) => c.recurring_id === r.id);

    while (changes.length > 0 && changes[0].effective_from <= nextDue) {
      const c = changes.shift()!;
      statements.push(
        DB.prepare(
          `UPDATE recurring_changes
              SET applied_at = ?, old_amount = ?, old_description = ?, old_due_day = ?
            WHERE id = ? AND user_id = ?`,
        ).bind(today, amount, description, dueDayOf({ ...r, due_on_payday: onPayday, due_day: anchor }, nextDue), c.id, userId),
      );
      amount = c.amount;
      description = c.description;
      if (r.frequency === "monthly" && c.due_day === 0) {
        onPayday = 1;
        nextDue = moveToPayday(nextDue, payday, today);
      } else if (r.frequency === "monthly" && c.due_day) {
        const moved = moveToDay({ ...r, due_on_payday: onPayday, due_day: anchor }, nextDue, c.due_day, today);
        onPayday = 0;
        nextDue = moved.nextDue;
        anchor = moved.dueDay;
      }
    }
    if (statements.length === 0) continue;

    // Guarded on the old next_due, so overlapping requests can't apply the same edit twice.
    statements.push(
      DB.prepare(
        `UPDATE recurring SET next_due = ?, amount = ?, description = ?, due_on_payday = ?, due_day = ?
          WHERE id = ? AND user_id = ? AND next_due = ?`,
      ).bind(nextDue, amount, description, onPayday, anchor, r.id, userId, r.next_due),
    );
    await DB.batch(statements);
  }
}
