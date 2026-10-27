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

/** The occurrence after `from`: the next pay date for a "due on pay day" item, else one period on. */
export function nextOccurrence(
  item: { frequency: string; due_on_payday: number },
  from: string,
  payday: number,
): string {
  return item.due_on_payday && item.frequency === "monthly" ? nextPayDate(from, payday) : advance(from, item.frequency);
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

/** How a monthly item is anchored: 0 = pay day, 1-31 = day of month, null = not monthly. */
export function dueDayOf(item: { frequency: string; due_on_payday: number }, nextDue: string): number | null {
  if (item.frequency !== "monthly") return null;
  return item.due_on_payday ? 0 : Number(nextDue.slice(8, 10));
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
  category_id: number | null;
  type: "income" | "expense";
  frequency: string;
  next_due: string;
  due_on_payday: number;
  savings_account_id: number | null;
  savings_direction: "deposit" | "withdraw" | null;
}

/**
 * Posts every recurring item that has come due as a real transaction and moves
 * its next_due forward, catching up on any periods missed since the last visit.
 * Also puts scheduled edits into effect once their date arrives.
 * Returns how many transactions were posted.
 */
export async function processDueRecurring(env: Env, userId: number): Promise<number> {
  const { DB } = env;
  const today = iso(new Date());
  const payday = await paydayFor(env, userId);

  // Items that are due, or have a scheduled edit whose date has arrived.
  const { results } = await DB.prepare(
    `SELECT id, amount, description, category_id, type, frequency, next_due, due_on_payday,
            savings_account_id, savings_direction
       FROM recurring
      WHERE user_id = ? AND active = 1
        AND (next_due <= ? OR id IN (
              SELECT recurring_id FROM recurring_changes
               WHERE user_id = ? AND applied_at IS NULL AND effective_from <= ?))`,
  )
    .bind(userId, today, userId, today)
    .all<DueRow>();

  const { results: changeRows } = await DB.prepare(
    `SELECT id, recurring_id, effective_from, amount, description, due_day
       FROM recurring_changes
      WHERE user_id = ? AND applied_at IS NULL AND effective_from <= ?
      ORDER BY effective_from, id`,
  )
    .bind(userId, today)
    .all<PendingChange>();

  let posted = 0;
  for (const r of results ?? []) {
    const statements: D1PreparedStatement[] = [];
    let nextDue = r.next_due;
    let onPayday = r.due_on_payday;
    let { amount, description } = r;
    const changes = (changeRows ?? []).filter((c) => c.recurring_id === r.id);
    // Track the balance locally so several catch-up periods are funded in order.
    let balance: number | null = null;

    // A scheduled edit takes effect for the first occurrence on or after its date,
    // so catching up over a pay day posts the old amount before it and the new one after.
    const applyChanges = (upTo: string) => {
      while (changes.length > 0 && changes[0].effective_from <= upTo) {
        const c = changes.shift()!;
        statements.push(
          DB.prepare(
            `UPDATE recurring_changes
                SET applied_at = ?, old_amount = ?, old_description = ?, old_due_day = ?
              WHERE id = ? AND user_id = ?`,
          ).bind(today, amount, description, dueDayOf({ ...r, due_on_payday: onPayday }, nextDue), c.id, userId),
        );
        amount = c.amount;
        description = c.description;
        if (r.frequency === "monthly" && c.due_day === 0) {
          onPayday = 1;
          nextDue = moveToPayday(nextDue, payday, today);
        } else if (r.frequency === "monthly" && c.due_day) {
          onPayday = 0;
          nextDue = moveDueDay(nextDue, c.due_day, today);
        }
      }
    };

    // The occurrence just posted, so it can be shown as "logged" for its pay period.
    const recordPost = (occurrence: string) =>
      DB.prepare(
        `INSERT INTO recurring_posts (user_id, recurring_id, transaction_id, occurrence, kind)
         VALUES (?, ?, last_insert_rowid(), ?, 'auto')`,
      ).bind(userId, r.id, occurrence);

    for (;;) {
      applyChanges(nextDue <= today ? nextDue : today);
      if (nextDue > today) break;

      if (r.savings_account_id) {
        if (balance === null) {
          const account = await DB.prepare("SELECT balance FROM savings_accounts WHERE id = ? AND user_id = ?")
            .bind(r.savings_account_id, userId)
            .first<{ balance: number }>();
          balance = account ? account.balance : -1; // -1: account is gone
        }
        const withdrawal = r.savings_direction === "withdraw";
        // Skip an occurrence we can't fund; it is tried again on the next visit.
        if (balance >= 0 && (!withdrawal || balance >= amount)) {
          balance += withdrawal ? -amount : amount;
          statements.push(
            DB.prepare("UPDATE savings_accounts SET balance = balance + ? WHERE id = ? AND user_id = ?")
              .bind(withdrawal ? -amount : amount, r.savings_account_id, userId),
            DB.prepare(
              `INSERT INTO transactions
                (user_id, amount, description, category_id, savings_account_id, transaction_kind, type, date)
               VALUES (?, ?, ?, NULL, ?, 'savings', ?, ?)`,
            ).bind(userId, amount, description, r.savings_account_id, r.type, nextDue),
            recordPost(nextDue),
          );
          posted++;
        }
      } else {
        statements.push(
          DB.prepare(
            "INSERT INTO transactions (user_id, amount, description, category_id, type, date) VALUES (?, ?, ?, ?, ?, ?)",
          ).bind(userId, amount, description, r.category_id, r.type, nextDue),
          recordPost(nextDue),
        );
        posted++;
      }
      nextDue = nextOccurrence({ frequency: r.frequency, due_on_payday: onPayday }, nextDue, payday);
    }

    // Guarded on the old next_due, so two overlapping requests can't both post the same run.
    statements.push(
      DB.prepare(
        `UPDATE recurring SET next_due = ?, amount = ?, description = ?, due_on_payday = ?
          WHERE id = ? AND user_id = ? AND next_due = ?`,
      ).bind(nextDue, amount, description, onPayday, r.id, userId, r.next_due),
    );
    await DB.batch(statements);
  }
  return posted;
}
