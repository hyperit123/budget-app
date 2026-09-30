// Shared helpers for the Cloudflare Pages Functions that make up the API.

export interface Env {
  DB: D1Database;
  /** HMAC key for signing session cookies. Falls back to PASSWORD if unset. */
  SESSION_SECRET?: string;
  PASSWORD?: string;
  /** Shared invite code required to create an account. */
  SIGNUP_CODE?: string;
}

type Ctx = EventContext<Env, string, unknown>;

export const SESSION_COOKIE = "budget_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
}

export const fail = (status: number, error: string) => json({ error }, status);
export const ok = () => json({ ok: true });

/** Parsed JSON body, or {} when the body is missing or malformed. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// Field coercion
// ---------------------------------------------------------------------------

export const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
export const isoDate = (v: unknown) => {
  const s = text(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : new Date().toISOString().slice(0, 10);
};
export const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T | null =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : null;

// ---------------------------------------------------------------------------
// Sessions: the cookie is "<userId>.<hmac(userId)>", the same format the old
// server-rendered app used, so signed-in users stay signed in across the move.
// ---------------------------------------------------------------------------

const enc = new TextEncoder();

const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

/** Hash an access code for storage / comparison. Never store the raw code. */
export async function hashCode(code: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(`budget-app:${code}`)));
}

export const signingSecret = (env: Env) => String(env.SESSION_SECRET || env.PASSWORD || "");

async function sign(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(value)));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sessionCookie(userId: number, env: Env): Promise<string> {
  const token = `${userId}.${await sign(String(userId), signingSecret(env))}`;
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}`;
}

export const clearedSessionCookie = () =>
  `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

/** The signed-in user's id, or null. */
export async function getUserId(req: Request, env: Env): Promise<number | null> {
  const token = readCookie(req, SESSION_COOKIE);
  const secret = signingSecret(env);
  if (!token || !secret) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const idPart = token.slice(0, dot);
  if (!timingSafeEqual(token.slice(dot + 1), await sign(idPart, secret))) return null;
  const id = Number(idPart);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function normalizeEmail(email: unknown): string | null {
  if (typeof email !== "string") return null;
  const e = email.trim().toLowerCase();
  if (e.length < 3 || e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
  return e;
}

/**
 * Wraps a handler so it only runs for a signed-in user. Every query in the API
 * must filter on the `userId` it is given: D1 has no row-level security, so
 * isolation is only as strong as the WHERE clause.
 */
export function authed(
  handler: (ctx: Ctx, userId: number) => Promise<Response>,
): PagesFunction<Env> {
  return async (ctx) => {
    const userId = await getUserId(ctx.request, ctx.env);
    if (!userId) return fail(401, "Not signed in");
    return handler(ctx as Ctx, userId);
  };
}

/** The numeric `[id]` route param, or null. */
export function idParam(ctx: Ctx): number | null {
  const n = Number(ctx.params.id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// ---------------------------------------------------------------------------
// Shared queries
// ---------------------------------------------------------------------------

export interface Category {
  id: number;
  user_id: number | null; // null = shared category
  name: string;
  type: "income" | "expense";
  color: string;
}

/** Categories visible to a user: their own plus the shared (user_id IS NULL) set. */
export async function categoriesFor(env: Env, userId: number): Promise<Category[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, user_id, name, type, color
       FROM categories
      WHERE user_id IS NULL OR user_id = ?
      ORDER BY (user_id IS NOT NULL), name`,
  )
    .bind(userId)
    .all<Category>();
  return results ?? [];
}

/** A valid category id for this user (own or shared), or null. */
export async function resolveCategoryId(env: Env, categoryId: number, userId: number) {
  if (!categoryId) return null;
  const row = await env.DB.prepare(
    "SELECT id FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
  )
    .bind(categoryId, userId)
    .first<{ id: number }>();
  return row ? row.id : null;
}

export async function savingsNamesFor(env: Env, userId: number) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, balance FROM savings_accounts WHERE user_id = ? ORDER BY name",
  )
    .bind(userId)
    .all<{ id: number; name: string; balance: number }>();
  return results ?? [];
}
