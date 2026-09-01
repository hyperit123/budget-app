"use server";

import { getDB } from "@/lib/db";
import { requireAuthenticated } from "@/lib/auth";
import { revalidatePath } from "next/cache";


// ---------- Categories ----------

export async function addCategory(formData: FormData) {
  await requireAuthenticated();
  const name = String(formData.get("name") || "").trim();
  const type = String(formData.get("type") || "expense");
  const color = String(formData.get("color") || "#f59e0b");
  if (!name) return;

  await (await getDB())
    .prepare("INSERT INTO categories (name, type, color) VALUES (?, ?, ?)")
    .bind(name, type, color)
    .run();

  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/");
}

export async function deleteCategory(id: number) {
  await requireAuthenticated();
  await (await getDB()).prepare("DELETE FROM categories WHERE id = ?").bind(id).run();
  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/");
}

// ---------- Transactions ----------

export async function addTransaction(formData: FormData) {
  await requireAuthenticated();
  const amount = parseFloat(String(formData.get("amount") || "0"));
  const description = String(formData.get("description") || "");
  const category_id = formData.get("category_id")
    ? Number(formData.get("category_id"))
    : null;
  const transactionKind = String(formData.get("transaction_kind") || "expense");
  if (!["expense", "payment", "income"].includes(transactionKind)) return;
  const type = transactionKind === "income" ? "income" : "expense";
  const date = String(formData.get("date") || new Date().toISOString().slice(0, 10));

  if (!amount || amount <= 0) return;

  await (await getDB())
    .prepare(
      `INSERT INTO transactions
       (amount, description, category_id, transaction_kind, type, date)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(amount, description, category_id, transactionKind, type, date)
    .run();

  revalidatePath("/transactions");
  revalidatePath("/");
}

export async function addSavingsMovement(formData: FormData) {
  await requireAuthenticated();
  const accountId = Number(formData.get("savings_account_id"));
  const amount = parseFloat(String(formData.get("amount") || "0"));
  const direction = String(formData.get("direction") || "deposit");
  const description = String(formData.get("description") || "").trim();
  const date = String(formData.get("date") || new Date().toISOString().slice(0, 10));

  if (!accountId || !Number.isFinite(amount) || amount <= 0) return;

  const db = await getDB();
  const account = await db
    .prepare("SELECT id, balance, name FROM savings_accounts WHERE id = ?")
    .bind(accountId)
    .first<{ id: number; balance: number; name: string }>();
  if (!account) return;

  const isWithdrawal = direction === "withdraw";
  if (isWithdrawal && account.balance < amount) return;

  await db
    .prepare("UPDATE savings_accounts SET balance = balance + ? WHERE id = ?")
    .bind(isWithdrawal ? -amount : amount, accountId)
    .run();
  await db
    .prepare(
      `INSERT INTO transactions
        (amount, description, category_id, savings_account_id, transaction_kind, type, date)
        VALUES (?, ?, NULL, ?, 'savings', ?, ?)`
    )
    .bind(amount, description || `${isWithdrawal ? "Withdrawal from" : "Deposit to"} ${account.name}`, accountId, isWithdrawal ? "income" : "expense", date)
    .run();

  revalidatePath("/transactions");
  revalidatePath("/savings");
  revalidatePath("/");
}

export async function deleteTransaction(id: number) {
  await requireAuthenticated();
  const db = await getDB();
  const transaction = await db
    .prepare("SELECT amount, type, savings_account_id FROM transactions WHERE id = ?")
    .bind(id)
    .first<{ amount: number; type: string; savings_account_id: number | null }>();
  if (transaction?.savings_account_id) {
    const balanceChange = transaction.type === "expense" ? -transaction.amount : transaction.amount;
    await db
      .prepare("UPDATE savings_accounts SET balance = MAX(0, balance + ?) WHERE id = ?")
      .bind(balanceChange, transaction.savings_account_id)
      .run();
  }
  await db.prepare("DELETE FROM transactions WHERE id = ?").bind(id).run();
  revalidatePath("/transactions");
  revalidatePath("/savings");
  revalidatePath("/");
}

// ---------- Recurring ----------

export async function addRecurring(formData: FormData) {
  await requireAuthenticated();
  const amount = parseFloat(String(formData.get("amount") || "0"));
  const description = String(formData.get("description") || "");
  const category_id = formData.get("category_id")
    ? Number(formData.get("category_id"))
    : null;
  const type = String(formData.get("type") || "expense");
  const frequency = String(formData.get("frequency") || "monthly");
  const next_due = String(formData.get("next_due") || new Date().toISOString().slice(0, 10));

  if (!amount || amount <= 0) return;

  await (await getDB())
    .prepare(
      "INSERT INTO recurring (amount, description, category_id, type, frequency, next_due) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(amount, description, category_id, type, frequency, next_due)
    .run();

  revalidatePath("/recurring");
  revalidatePath("/");
}

export async function deleteRecurring(id: number) {
  await requireAuthenticated();
  await (await getDB()).prepare("DELETE FROM recurring WHERE id = ?").bind(id).run();
  revalidatePath("/recurring");
  revalidatePath("/");
}

export async function toggleRecurring(id: number, active: boolean) {
  await requireAuthenticated();
  await (await getDB())
    .prepare("UPDATE recurring SET active = ? WHERE id = ?")
    .bind(active ? 1 : 0, id)
    .run();
  revalidatePath("/recurring");
}

// ---------- Savings ----------

export async function addSavingsAccount(formData: FormData) {
  await requireAuthenticated();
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
       (name, type, balance, target, monthly_contribution, interest_rate)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(name, type, balance, target, monthlyContribution, interestRate)
    .run();

  revalidatePath("/savings");
  revalidatePath("/");
}

export async function deleteSavingsAccount(id: number) {
  await requireAuthenticated();
  await (await getDB()).prepare("DELETE FROM savings_accounts WHERE id = ?").bind(id).run();
  revalidatePath("/savings");
  revalidatePath("/");
}

export async function updateSavingsBalance(id: number, change: number) {
  await requireAuthenticated();
  if (!Number.isFinite(change) || change === 0) return;

  await (await getDB())
    .prepare("UPDATE savings_accounts SET balance = MAX(0, balance + ?) WHERE id = ?")
    .bind(change, id)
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
  await requireAuthenticated();
  await (await getDB())
    .prepare("UPDATE savings_accounts SET affordability_visible = ? WHERE id = ?")
    .bind(visible ? 1 : 0, id)
    .run();
  revalidatePath("/savings");
}

export async function toggleSavingsIncludeInNet(id: number, included: boolean) {
  await requireAuthenticated();
  await (await getDB())
    .prepare("UPDATE savings_accounts SET include_in_net = ? WHERE id = ?")
    .bind(included ? 1 : 0, id)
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
  await requireAuthenticated();
  const db = await getDB();
  const today = new Date().toISOString().slice(0, 10);

  const due = await db
    .prepare("SELECT * FROM recurring WHERE active = 1 AND next_due <= ?")
    .bind(today)
    .all();

  const rows = (due.results || []) as any[];

  for (const r of rows) {
    let nextDue = r.next_due as string;
    // Catch up if multiple periods have passed since last visit
    while (nextDue <= today) {
      await db
        .prepare(
          "INSERT INTO transactions (amount, description, category_id, type, date) VALUES (?, ?, ?, ?, ?)"
        )
        .bind(r.amount, r.description, r.category_id, r.type, nextDue)
        .run();
      nextDue = advanceDate(nextDue, r.frequency);
    }
    await db.prepare("UPDATE recurring SET next_due = ? WHERE id = ?").bind(nextDue, r.id).run();
  }

  if (rows.length > 0) {
    revalidatePath("/transactions");
    revalidatePath("/");
  }
}

// ---------- Settings ----------

export async function updatePayday(formData: FormData) {
  await requireAuthenticated();
  const payday = Math.min(28, Math.max(1, Number(formData.get("payday_of_month")) || 12));

  await (await getDB())
    .prepare(
      `INSERT INTO app_settings (id, payday_of_month) VALUES (1, ?)
       ON CONFLICT(id) DO UPDATE SET payday_of_month = excluded.payday_of_month`
    )
    .bind(payday)
    .run();

  revalidatePath("/");
}
