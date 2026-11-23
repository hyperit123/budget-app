"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { get, setUnauthorizedHandler } from "./api";
import { clearLiveNotification } from "./liveNotification";
import { clearCache } from "./store";
import type { AuthUser } from "./types";

type AuthState =
  | { status: "loading"; user: null }
  | { status: "authed"; user: AuthUser }
  | { status: "anon"; user: null };

const LOADING: AuthState = { status: "loading", user: null };
const ANON: AuthState = { status: "anon", user: null };
const CACHE_KEY = "budget-user";
/** How old a check can be before a newly mounted view quietly confirms it again. */
const STALE_MS = 30_000;

/**
 * One shared session for the whole page. Logging in or out publishes the new
 * state and everything on screen follows in the same tick. The last signed-in
 * user is remembered for the next page load so the app shell renders at once
 * while the server confirms it.
 */
let state: AuthState = LOADING;
let checkedAt = 0;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: AuthState) {
  state = next;
  listeners.forEach((l) => l());
}

function remember(user: AuthUser | null) {
  try {
    if (user) sessionStorage.setItem(CACHE_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(CACHE_KEY);
  } catch {
    /* private mode or storage off: we just fetch instead */
  }
}

function remembered(): AuthUser | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

/** Called after login/signup/logout so the whole page updates immediately. */
export function setAuthUser(user: AuthUser | null) {
  remember(user);
  if (!user) {
    clearCache();
    // Don't leave figures on the lock screen once signed out.
    void clearLiveNotification();
  }
  publish(user ? { status: "authed", user } : ANON);
}

setUnauthorizedHandler(() => setAuthUser(null));

/** Ask the server who we are. Concurrent callers share one request. */
function confirm(): Promise<void> {
  inFlight ??= get<{ user: AuthUser | null }>("/api/me")
    .then(({ user }) => {
      checkedAt = Date.now();
      setAuthUser(user);
    })
    .catch(() => {
      // Offline or a failed request: keep a remembered user rather than
      // throwing everyone out to the login page.
      if (state.status === "loading") {
        const user = remembered();
        publish(user ? { status: "authed", user } : ANON);
      }
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
};

/**
 * The current session. With `redirect`, a signed-out visitor is sent to /login
 * (remembering where they were headed).
 */
export function useAuth(redirect = false): AuthState {
  const router = useRouter();
  const snapshot = useSyncExternalStore(subscribe, () => state, () => LOADING);

  useEffect(() => {
    if (state.status === "loading") {
      const user = remembered();
      if (user) publish({ status: "authed", user });
      void confirm();
    } else if (Date.now() - checkedAt > STALE_MS) {
      void confirm();
    }
  }, []);

  useEffect(() => {
    if (redirect && snapshot.status === "anon") {
      const next = window.location.pathname === "/" ? "" : `?next=${encodeURIComponent(window.location.pathname)}`;
      router.replace(`/login${next}`);
    }
  }, [redirect, snapshot.status, router]);

  return snapshot;
}
