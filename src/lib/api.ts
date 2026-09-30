export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
/** Called when the server says the session is gone, so the whole UI can drop to the login page. */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

async function req<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection.", 0);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/api/login")) onUnauthorized?.();
    throw new ApiError(data?.error ?? `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const get = <T>(path: string) => req<T>(path);
export const post = <T = { ok: true }>(path: string, body: unknown = {}) => req<T>(path, "POST", body);
export const put = <T = { ok: true }>(path: string, body: unknown = {}) => req<T>(path, "PUT", body);
export const patch = <T = { ok: true }>(path: string, body: unknown = {}) => req<T>(path, "PATCH", body);
export const del = <T = { ok: true }>(path: string, body?: unknown) => req<T>(path, "DELETE", body);
