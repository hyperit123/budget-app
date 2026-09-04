"use server";

import { redirect } from "next/navigation";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDB } from "@/lib/db";
import { hashCode, startSession, endSession, requireUserId } from "@/lib/auth";

function clean(email: unknown): string {
  return String(email || "").trim().toLowerCase();
}

export async function login(formData: FormData) {
  const email = clean(formData.get("email"));
  const code = String(formData.get("access_code") || "");
  if (!email || !code) redirect("/?error=missing");

  const user = await (await getDB())
    .prepare("SELECT id, access_code_hash FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: number; access_code_hash: string }>();

  if (!user || user.access_code_hash !== (await hashCode(code))) {
    redirect("/?error=invalid");
  }

  await startSession(user.id);
  redirect("/");
}

export async function signup(formData: FormData) {
  const email = clean(formData.get("email"));
  const code = String(formData.get("access_code") || "");
  const invite = String(formData.get("signup_code") || "");

  const { env } = await getCloudflareContext({ async: true });
  const required = String((env as unknown as CloudflareEnv).SIGNUP_CODE || "");

  if (!required || invite !== required) redirect("/?mode=signup&error=signup-code");
  if (!email.includes("@")) redirect("/?mode=signup&error=email");
  if (code.length < 6) redirect("/?mode=signup&error=weak");

  const db = await getDB();
  const existing = await db
    .prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: number }>();
  if (existing) redirect("/?mode=signup&error=exists");

  const res = await db
    .prepare("INSERT INTO users (email, access_code_hash) VALUES (?, ?)")
    .bind(email, await hashCode(code))
    .run();
  const userId = Number(res.meta.last_row_id);

  await db
    .prepare("INSERT OR IGNORE INTO app_settings (user_id, payday_of_month) VALUES (?, 12)")
    .bind(userId)
    .run();
  await db
    .prepare(
      "INSERT OR IGNORE INTO net_carryover (user_id, carried_amount, last_processed_month) VALUES (?, 0, strftime('%Y-%m','now'))"
    )
    .bind(userId)
    .run();

  await startSession(userId);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/");
}

export async function deleteAccount(formData: FormData) {
  const userId = await requireUserId();

  // Require the account's own access code as confirmation.
  const code = String(formData.get("access_code") || "");
  const db = await getDB();
  const user = await db
    .prepare("SELECT access_code_hash FROM users WHERE id = ?")
    .bind(userId)
    .first<{ access_code_hash: string }>();
  if (!user || user.access_code_hash !== (await hashCode(code))) {
    redirect("/account?error=invalid");
  }

  // Remove all of this user's data. Shared categories (user_id IS NULL) are left alone.
  for (const table of [
    "transactions",
    "recurring",
    "savings_accounts",
    "categories",
    "app_settings",
    "net_carryover",
  ]) {
    await db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).bind(userId).run();
  }
  await db.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();

  await endSession();
  redirect("/");
}
