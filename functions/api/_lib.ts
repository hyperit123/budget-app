// Shared helpers for the Cloudflare Pages Functions that make up the API.

export interface Env {
  DB: D1Database;
  // Optional. When unset, DEFAULT_SIGNUP_CODE below is used instead.
  SIGNUP_CODE?: string;
}

// Built-in fallback invite code so signups work before any secret is set (the
// same approach as jackknife-app). Override it with a secret, which Pages keeps
// separately for Production and Preview:
//   npx wrangler pages secret put SIGNUP_CODE --project-name=budget-app
export const DEFAULT_SIGNUP_CODE = "budget-crew";

/** The invite code actually in effect, and whether it is the built-in default. */
export function resolveSignupCode(env: Env): { code: string; usingDefault: boolean } {
  const secret = (env.SIGNUP_CODE || "").trim();
  return secret ? { code: secret, usingDefault: false } : { code: DEFAULT_SIGNUP_CODE, usingDefault: true };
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
// Sessions live in the database, as in jackknife-app: login hands out a random
// token, only its hash is stored, and the cookie is just that token. There is
// no signing secret, so logging in works on every deployment, preview included.
// ---------------------------------------------------------------------------

const enc = new TextEncoder();

const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

export const sha256Hex = async (input: string) => toHex(await crypto.subtle.digest("SHA-256", enc.encode(input)));

/** Hash an access code for storage / comparison. Never store the raw code. */
export const hashCode = (code: string) => sha256Hex(`budget-app:${code}`);

const newSessionToken = () => toHex(crypto.getRandomValues(new Uint8Array(32)).buffer);

const cookieValue = (token: string, maxAge: number) =>
  `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;

export const clearedSessionCookie = () => cookieValue("", 0);

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

/** Starts a session for the user and returns the Set-Cookie header value. */
export async function createSession(env: Env, userId: number): Promise<string> {
  const token = newSessionToken();
  const now = Date.now();
  await env.DB.batch([
    // Tidy this user's expired sessions while we are here.
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(userId, now),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(await sha256Hex(token), userId, now, now + SESSION_TTL_SECONDS * 1000),
  ]);
  return cookieValue(token, SESSION_TTL_SECONDS);
}

/** Ends the session the request came with, if any. */
export async function endSession(req: Request, env: Env) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
  }
}

/** The signed-in user's id, or null. */
export async function getUserId(req: Request, env: Env): Promise<number | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ user_id: number; expires_at: number }>();
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return row.user_id;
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
