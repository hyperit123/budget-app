import { getCloudflareContext } from "@opennextjs/cloudflare";
import { cookies, headers } from "next/headers";

const SESSION_COOKIE = "budget_session";

async function getPassword(): Promise<string> {
  const { env } = await getCloudflareContext({ async: true });
  return String((env as unknown as CloudflareEnv).PASSWORD || "");
}

async function createSessionToken(password: string): Promise<string> {
  const data = new TextEncoder().encode("budget-app-session");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, data);
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function isAuthenticated(): Promise<boolean> {
  const password = await getPassword();
  if (!password) return false;

  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  return session === (await createSessionToken(password));
}

export async function requireAuthenticated(): Promise<void> {
  if (!(await isAuthenticated())) {
    throw new Error("Authentication required");
  }
}

export async function signIn(password: string): Promise<boolean> {
  const configuredPassword = await getPassword();
  if (!configuredPassword || password !== configuredPassword) return false;

  const protocol = (await headers()).get("x-forwarded-proto");

  (await cookies()).set(SESSION_COOKIE, await createSessionToken(configuredPassword), {
    httpOnly: true,
    sameSite: "lax",
    secure: protocol === "https",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return true;
}