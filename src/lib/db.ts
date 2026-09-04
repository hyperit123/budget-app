import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function getDB(): Promise<D1Database> {
  const { env } = await getCloudflareContext({ async: true });
  return (env as unknown as CloudflareEnv).DB;
}

export type Category = {
  id: number;
  user_id: number | null; // null = shared/common category
  name: string;
  type: "income" | "expense";
  color: string;
};

export type Transaction = {
  id: number;
  amount: number;
  description: string | null;
  category_id: number | null;
  type: "income" | "expense";
  date: string; // YYYY-MM-DD
  created_at: string;
};

export type Recurring = {
  id: number;
  amount: number;
  description: string | null;
  category_id: number | null;
  type: "income" | "expense";
  frequency: "weekly" | "monthly" | "yearly";
  next_due: string;
  active: number;
};

export type SavingsAccount = {
  id: number;
  name: string;
  type: "emergency" | "holiday" | "home" | "retirement" | "general";
  balance: number;
  target: number;
  monthly_contribution: number;
  interest_rate: number;
  include_in_net: number;
  created_at: string;
};

// ---------------------------------------------------------------------------
// Per-user scoping helpers.
//
// D1 has no row-level security: isolation is only as strong as the WHERE
// clause on every query. Route reads/writes through these helpers (or copy
// the pattern) so a `user_id` filter can never be forgotten.
// ---------------------------------------------------------------------------

/** Categories visible to a user: their own plus the shared (user_id IS NULL) set. */
export async function getCategoriesForUser(userId: number): Promise<Category[]> {
  const db = await getDB();
  const { results } = await db
    .prepare(
      `SELECT id, user_id, name, type, color
         FROM categories
        WHERE user_id IS NULL OR user_id = ?
        ORDER BY (user_id IS NOT NULL), name`
    )
    .bind(userId)
    .all<Category>();
  return results ?? [];
}

/**
 * True if the row in `table` with `id` is owned by `userId`.
 * Shared category rows (user_id IS NULL) are intentionally NOT owned by anyone,
 * so users cannot edit or delete them.
 */
export async function userOwnsRow(
  table: "transactions" | "recurring" | "savings_accounts" | "categories",
  id: number,
  userId: number
): Promise<boolean> {
  const db = await getDB();
  const row = await db
    .prepare(`SELECT 1 AS ok FROM ${table} WHERE id = ? AND user_id = ?`)
    .bind(id, userId)
    .first<{ ok: number }>();
  return !!row;
}

/** A valid category id for this user (own or shared), or null. Use before inserting a transaction. */
export async function resolveCategoryId(
  categoryId: number | null,
  userId: number
): Promise<number | null> {
  if (categoryId == null) return null;
  const db = await getDB();
  const row = await db
    .prepare(
      "SELECT id FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)"
    )
    .bind(categoryId, userId)
    .first<{ id: number }>();
  return row ? row.id : null;
}

/** Payday setting for a user, defaulting to 12 if no row yet. */
export async function getPaydayForUser(userId: number): Promise<number> {
  const db = await getDB();
  const row = await db
    .prepare("SELECT payday_of_month FROM app_settings WHERE user_id = ?")
    .bind(userId)
    .first<{ payday_of_month: number }>();
  return row?.payday_of_month ?? 12;
}
