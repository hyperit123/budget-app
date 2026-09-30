import type { Env } from "./_lib";

/** Advance a YYYY-MM-DD date by one period. */
function advance(dateStr: string, frequency: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (frequency === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  else if (frequency === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

interface DueRow {
  id: number;
  amount: number;
  description: string | null;
  category_id: number | null;
  type: "income" | "expense";
  frequency: string;
  next_due: string;
  savings_account_id: number | null;
  savings_direction: "deposit" | "withdraw" | null;
}

/**
 * Posts every recurring item that has come due as a real transaction and moves
 * its next_due forward, catching up on any periods missed since the last visit.
 * Returns how many transactions were posted.
 */
export async function processDueRecurring(env: Env, userId: number): Promise<number> {
  const { DB } = env;
  const today = new Date().toISOString().slice(0, 10);

  const { results } = await DB.prepare(
    `SELECT id, amount, description, category_id, type, frequency, next_due, savings_account_id, savings_direction
       FROM recurring WHERE user_id = ? AND active = 1 AND next_due <= ?`,
  )
    .bind(userId, today)
    .all<DueRow>();

  let posted = 0;
  for (const r of results ?? []) {
    const statements: D1PreparedStatement[] = [];
    let nextDue = r.next_due;
    // Track the balance locally so several catch-up periods are funded in order.
    let balance: number | null = null;

    while (nextDue <= today) {
      if (r.savings_account_id) {
        if (balance === null) {
          const account = await DB.prepare("SELECT balance FROM savings_accounts WHERE id = ? AND user_id = ?")
            .bind(r.savings_account_id, userId)
            .first<{ balance: number }>();
          balance = account ? account.balance : -1; // -1: account is gone
        }
        const withdrawal = r.savings_direction === "withdraw";
        // Skip an occurrence we can't fund; it is tried again on the next visit.
        if (balance >= 0 && (!withdrawal || balance >= r.amount)) {
          balance += withdrawal ? -r.amount : r.amount;
          statements.push(
            DB.prepare("UPDATE savings_accounts SET balance = balance + ? WHERE id = ? AND user_id = ?")
              .bind(withdrawal ? -r.amount : r.amount, r.savings_account_id, userId),
            DB.prepare(
              `INSERT INTO transactions
                (user_id, amount, description, category_id, savings_account_id, transaction_kind, type, date)
               VALUES (?, ?, ?, NULL, ?, 'savings', ?, ?)`,
            ).bind(userId, r.amount, r.description, r.savings_account_id, r.type, nextDue),
          );
          posted++;
        }
      } else {
        statements.push(
          DB.prepare(
            "INSERT INTO transactions (user_id, amount, description, category_id, type, date) VALUES (?, ?, ?, ?, ?, ?)",
          ).bind(userId, r.amount, r.description, r.category_id, r.type, nextDue),
        );
        posted++;
      }
      nextDue = advance(nextDue, r.frequency);
    }

    // Guarded on the old next_due, so two overlapping requests can't both post the same run.
    statements.push(
      DB.prepare("UPDATE recurring SET next_due = ? WHERE id = ? AND user_id = ? AND next_due = ?")
        .bind(nextDue, r.id, userId, r.next_due),
    );
    await DB.batch(statements);
  }
  return posted;
}
