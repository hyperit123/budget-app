"use server";

import { getDB, resolveCategoryId } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { revalidatePath } from "next/cache";


// ---------- Categories ----------

export async function addCategory(formData: FormData) {
  const userId = await requireUserId();
  const name = String(formData.get("name") || "").trim();
  const type = String(formData.get("type") || "expense");
  const color = String(formData.get("color") || "#f59e0b");
  if (!name) return;

  await (await getDB())
    .prepare("INSERT INTO categories (user_id, name, type, color) VALUES (?, ?, ?, ?)")
    .bind(userId, name, type, color)
    .run();

  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/");
}

export async function deleteCategory(id: number) {
  const userId = await requireUserId();
  // Only the owner can delete; shared categories (user_id IS NULL) are protected.
  await (await getDB())
    .prepare("DELETE FROM categories WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .run();
  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/");
}

// ---------- Transactions ----------

export async function addTransaction(formData: FormData) {
  const userId = await requireUserId();
  const amount = parseFloat(String(formData.get("amount") || "0"));
  const description = String(formData.get("description") || "");
  const rawCategoryId = formData.get("category_id") ? Number(formData.get("category_id")) : null;
  const category_id = await resolveCategoryId(rawCategoryId, userId);
  const transactionKind = String(formData.get("transaction_kind") || "expense");
  if (!["expense", "payment", "income"].includes(transactionKind)) return;
  const type = transactionKind === "income" ? "income" : "expense";
  const date = String(formData.get("date") || new Date().toISOString().slice(0, 10));

  if (!amount || amount <= 0) return;

  await (await getDB())
    .prepare(
      `INSERT INTO transactions
       (user_id, amount, description, category_id, transaction_kind, type, date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(userId, amount, description, category_id, transactionKind, type, date)
    .run();

  revalidatePath("/transactions");
  revalidatePath("/");
}

export async function addSavingsMovement(formData: FormData) {
  const userId = await requireUserId();
  const accountId = Number(formData.get("savings_account_id"));
  const amount = parseFloat(String(formData.get("amount") || "0"));
  const direction = String(formData.get("direction") || "deposit");
  const description = String(formData.get("description") || "").trim();
  const date = String(formData.get("date") || new Date().toISOString().slice(0, 10));
  if (!accountId || !Number.isFinite(amount) || amount <= 0) return;

  const db = await getDB();
  const account = await db
    .prepare("SELECT id, balance, name FROM savings_accounts WHERE id = ? AND user_id = ?")
    .bind(accountId, userId)
    .first<{ id: number; balance: number; name: string }>();
  if (!account) return;

  const isWithdrawal = direction === "withdraw";
  if (isWithdrawal && account.balance < amount) return;

  await db
    .prepare("UPDATE savings_accounts SET balance = balance + ? WHERE id = ? AND user_id = ?")
    .bind(isWithdrawal ? -amount : amount, accountId, userId)
    .run();
  await db
    .prepare(
      `INSERT INTO transactions
        (user_id, amount, description, category_id, savings_account_id, transaction_kind, type, date)
        VALUES (?, ?, ?, NULL, ?, 'savings', ?, ?)`
    )
    .bind(
      userId,
      amount,
      description || `${isWithdrawal ? "Withdrawal from" : "Deposit to"} ${account.name}`,
      accountId,
      isWithdrawal ? "income" : "expense",
      date
    )
    .run();

  revalidatePath("/transactions");
  revalidatePath("/savings");
  revalidatePath("/");
}

export async function deleteTransaction(id: number) {
  const userId = await requireUserId();
  const db = await getDB();
  const transaction = await db
    .prepare("SELECT amount, type, savings_account_id FROM transactions WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<{ amount: number; type: string; savings_account_id: number | null }>();
  if (!transaction) return;
  if (transaction.savings_account_id) {
    const balanceChange = transaction.type === "expense" ? -transaction.amount : transaction.amount;
    await db
      .prepare("UPDATE savings_accounts SET balance = MAX(0, balance + ?) WHERE id = ? AND user_id = ?")
      .bind(balanceChange, transaction.savings_account_id, userId)
      .run();
  }
  await db.prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?").bind(id, userId).run();
  revalidatePath("/transactions");
  revalidatePath("/savings");
  revalidatePath("/");
}

// ---------- Recurring ----------

export async function addRecurring(formData: FormData) {
  const userId = await requireUserId();
  const amount = parseFloat(String(formData.get("amount") || "0"));
  const description = String(formData.get("description") || "");
  const rawCategoryId = formData.get("category_id") ? Number(formData.get("category_id")) : null;
  const category_id = await resolveCategoryId(rawCategoryId, userId);
  const type = String(formData.get("type") || "expense");
  const frequency = String(formData.get("frequency") || "monthly");
  const next_due = String(formData.get("next_due") || new Date().toISOString().slice(0, 10));

  if (!amount || amount <= 0) return;
  if (!["weekly", "monthly", "yearly"].includes(frequency)) return;

  await (await getDB())
    .prepare(
      "INSERT INTO recurring (user_id, amount, description, category_id, type, frequency, next_due) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(userId, amount, description, category_id, type, frequency, next_due)
    .run();

  revalidatePath("/recurring");
  revalidatePath("/");
}

export async function addRecurringSavings(formData: FormData) {
  const userId = await requireUserId();
  const amount = parseFloat(String(formData.get("amount") || "0"));
  const accountId = Number(formData.get("savings_account_id"));
  const direction = String(formData.get("direction") || "deposit");
  const frequency = String(formData.get("frequency") || "monthly");
  const next_due = String(formData.get("next_due") || new Date().toISOString().slice(0, 10));
  const description = String(formData.get("description") || "").trim();

  if (!amount || amount <= 0 || !accountId) return;
  if (!["weekly", "monthly", "yearly"].includes(frequency)) return;
  if (!["deposit", "withdraw"].includes(direction)) return;

  const db = await getDB();
  const account = await db
    .prepare("SELECT name FROM savings_accounts WHERE id = ? AND user_id = ?")
    .bind(accountId, userId)
    .first<{ name: string }>();
  if (!account) return;

  const isWithdrawal = direction === "withdraw";

  await db
    .prepare(
      `INSERT INTO recurring
        (user_id, amount, description, category_id, type, frequency, next_due, savings_account_id, savings_direction)
        VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)`
    )
    .bind(
      userId,
      amount,
      description || `${isWithdrawal ? "Withdrawal from" : "Deposit to"} ${account.name}`,
      isWithdrawal ? "income" : "expense",
      frequency,
      next_due,
      accountId,
      direction
    )
    .run();

  revalidatePath("/recurring");
  revalidatePath("/savings");
  revalidatePath("/");
}

export async function deleteRecurring(id: number) {
  const userId = await requireUserId();
  await (await getDB())
    .prepare("DELETE FROM recurring WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .run();
  revalidatePath("/recurring");
  revalidatePath("/");
}

export async function toggleRecurring(id: number, active: boolean) {
  const userId = await requireUserId();
  await (await getDB())
    .prepare("UPDATE recurring SET active = ? WHERE id = ? AND user_id = ?")
    .bind(active ? 1 : 0, id, userId)
    .run();
  revalidatePath("/recurring");
}

// ---------- Savings ----------

export async function addSavingsAccount(formData: FormData) {
  const userId = await requireUserId();
  const name = String(formData.get("name") || "").trim();
  const type = String(formData.get("type") || "general");
  const balance = Math.max(0, parseFloat(String(formData.get("balance") || "0")) || 0);
  const target = Math.max(0, parseFloat(String(formData.get("target") || "0")) || 0);
  const monthlyContribution = Math.max(
    0,
    parseFloat(String(formData.get("monthly_contribution") || "0")) || 0
  );
  const interestRate = Math.max(0, parseFloat(String(formData.get("interest_rate") || "0")) || 0);

  if (!name) return;

  await (await getDB())
    .prepare(
      `INSERT INTO savings_accounts
       (user_id, name, type, balance, target, monthly_contribution, interest_rate)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(userId, name, type, balance, target, monthlyContribution, interestRate)
    .run();

  revalidatePath("/savings");
  revalidatePath("/");
}

export async function deleteSavingsAccount(id: number) {
  const userId = await requireUserId();
  await (await getDB())
    .prepare("DELETE FROM savings_accounts WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .run();
  revalidatePath("/savings");
  revalidatePath("/");
}

export async function updateSavingsBalance(id: number, change: number) {
  const userId = await requireUserId();
  if (!Number.isFinite(change) || change === 0) return;

  await (await getDB())
    .prepare("UPDATE savings_accounts SET balance = MAX(0, balance + ?) WHERE id = ? AND user_id = ?")
    .bind(change, id, userId)
    .run();

  revalidatePath("/savings");
  revalidatePath("/");
}

export async function changeSavingsBalance(formData: FormData) {
  const id = Number(formData.get("id"));
  const amount = Math.abs(parseFloat(String(formData.get("amount") || "0")) || 0);
  const direction = String(formData.get("direction") || "deposit");
  if (!id || !amount) return;
  await updateSavingsBalance(id, direction === "withdraw" ? -amount : amount);
}

export async function toggleSavingsAffordability(id: number, visible: boolean) {
  const userId = await requireUserId();
  await (await getDB())
    .prepare("UPDATE savings_accounts SET affordability_visible = ? WHERE id = ? AND user_id = ?")
    .bind(visible ? 1 : 0, id, userId)
    .run();
  revalidatePath("/savings");
}

export async function toggleSavingsIncludeInNet(id: number, included: boolean) {
  const userId = await requireUserId();
  await (await getDB())
    .prepare("UPDATE savings_accounts SET include_in_net = ? WHERE id = ? AND user_id = ?")
    .bind(included ? 1 : 0, id, userId)
    .run();
  revalidatePath("/savings");
  revalidatePath("/");
}

// Advances next_due by one period
function advanceDate(dateStr: string, freq: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  if (freq === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  else if (freq === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1); // monthly
  return d.toISOString().slice(0, 10);
}

// Call this on dashboard load: posts any recurring items that are due
// as real transactions, then bumps next_due forward.
export async function processDueRecurring() {
  const userId = await requireUserId();
  const db = await getDB();
  const today = new Date().toISOString().slice(0, 10);

  const due = await db
    .prepare("SELECT * FROM recurring WHERE user_id = ? AND active = 1 AND next_due <= ?")
    .bind(userId, today)
    .all();

  const rows = (due.results || []) as any[];

  for (const r of rows) {
    let nextDue = r.next_due as string;
    // Catch up if multiple periods have passed since last visit
    while (nextDue <= today) {
      if (r.savings_account_id) {
        const isWithdrawal = r.savings_direction === "withdraw";
        const account = await db
          .prepare("SELECT balance FROM savings_accounts WHERE id = ? AND user_id = ?")
          .bind(r.savings_account_id, userId)
          .first<{ balance: number }>();
        // Skip an occurrence we can't fund; try again next visit.
        if (account && (!isWithdrawal || account.balance >= r.amount)) {
          await db
            .prepare("UPDATE savings_accounts SET balance = balance + ? WHERE id = ? AND user_id = ?")
            .bind(isWithdrawal ? -r.amount : r.amount, r.savings_account_id, userId)
            .run();
          await db
            .prepare(
              `INSERT INTO transactions
                (user_id, amount, description, category_id, savings_account_id, transaction_kind, type, date)
                VALUES (?, ?, ?, NULL, ?, 'savings', ?, ?)`
            )
            .bind(userId, r.amount, r.description, r.savings_account_id, r.type, nextDue)
            .run();
        }
      } else {
        await db
          .prepare(
            "INSERT INTO transactions (user_id, amount, description, category_id, type, date) VALUES (?, ?, ?, ?, ?, ?)"
          )
          .bind(userId, r.amount, r.description, r.category_id, r.type, nextDue)
          .run();
      }
      nextDue = advanceDate(nextDue, r.frequency);
    }
    await db
      .prepare("UPDATE recurring SET next_due = ? WHERE id = ? AND user_id = ?")
      .bind(nextDue, r.id, userId)
      .run();
  }

  if (rows.length > 0) {
    revalidatePath("/transactions");
    revalidatePath("/savings");
    revalidatePath("/");
  }
}

// ---------- Maintenance ----------

// Deletes the current user's transactions older than `months` months.
// Savings-movement rows are kept — removing them would orphan the account
// history without changing the stored balance.
export async function deleteOldTransactions(formData: FormData) {
  const userId = await requireUserId();
  const months = Math.min(120, Math.max(1, Number(formData.get("months")) || 6));

  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  await (await getDB())
    .prepare(
      "DELETE FROM transactions WHERE user_id = ? AND date < ? AND savings_account_id IS NULL"
    )
    .bind(userId, cutoffStr)
    .run();

  revalidatePath("/transactions");
  revalidatePath("/account");
  revalidatePath("/");
}

// ---------- Settings ----------

export async function updatePayday(formData: FormData) {
  const userId = await requireUserId();
  const payday = Math.min(28, Math.max(1, Number(formData.get("payday_of_month")) || 12));

  await (await getDB())
    .prepare(
      `INSERT INTO app_settings (user_id, payday_of_month) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET payday_of_month = excluded.payday_of_month`
    )
    .bind(userId, payday)
    .run();

  revalidatePath("/");
}
