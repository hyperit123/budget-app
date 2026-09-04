import { getCloudflareContext } from "@opennextjs/cloudflare";
import { cookies, headers } from "next/headers";

const SESSION_COOKIE = "budget_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

async function env(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as CloudflareEnv;
}

/** HMAC key for signing session cookies. SESSION_SECRET preferred, PASSWORD as fallback. */
async function signingSecret(): Promise<string> {
  const e = await env();
  return String(e.SESSION_SECRET || e.PASSWORD || "");
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Hash an access code for storage / comparison. Never store the raw code. */
export async function hashCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`budget-app:${code}`)
  );
  return toHex(digest);
}

async function sign(value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(await signingSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return toHex(sig);
}

// Cookie value format: "<userId>.<hmac(userId)>"
async function makeToken(userId: number): Promise<string> {
  return `${userId}.${await sign(String(userId))}`;
}

async function readToken(token: string | undefined): Promise<number | null> {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const idPart = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!(await signingSecret())) return null;
  if (sig !== (await sign(idPart))) return null;
  const id = Number(idPart);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** The signed-in user's id, or null. */
export async function getCurrentUserId(): Promise<number | null> {
  return readToken((await cookies()).get(SESSION_COOKIE)?.value);
}

/** The signed-in user's id, or throw. Use this in every server action / query. */
export async function requireUserId(): Promise<number> {
  const id = await getCurrentUserId();
  if (!id) throw new Error("Authentication required");
  return id;
}

export async function isAuthenticated(): Promise<boolean> {
  return (await getCurrentUserId()) !== null;
}

/** The signed-in user's row, or null if not signed in / the account no longer exists. */
export async function getSessionUser(): Promise<{ id: number; email: string } | null> {
  const id = await getCurrentUserId();
  if (!id) return null;
  const { getDB } = await import("./db");
  const db = await getDB();
  const user = await db
    .prepare("SELECT id, email FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: number; email: string }>();
  return user ?? null;
}

/** Back-compat shim for existing call sites; prefer requireUserId(). */
export async function requireAuthenticated(): Promise<void> {
  await requireUserId();
}

export async function startSession(userId: number): Promise<void> {
  const proto = (await headers()).get("x-forwarded-proto");
  (await cookies()).set(SESSION_COOKIE, await makeToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: proto === "https",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
