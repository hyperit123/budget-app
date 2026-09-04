interface CloudflareEnv {
  DB: D1Database;
  PASSWORD: string;
  /** HMAC key for signing session cookies. Falls back to PASSWORD if unset. */
  SESSION_SECRET?: string;
  /** Shared invite code required to create a new account. */
  SIGNUP_CODE?: string;
}
