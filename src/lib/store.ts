"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { get } from "./api";
import { scheduleLiveRefresh } from "./liveNotification";

/**
 * A tiny stale-while-revalidate cache, so moving between tabs shows the last
 * data instantly and quietly refreshes it in the background. What is on screen is
 * also refetched every few seconds while the app is visible, and right away when it
 * comes back into view, so changes made on another device show up quickly.
 *
 *  - useApi(key)        reads a key (an API path) and loads it when missing or stale
 *  - revalidate()       after a change: refetch what's on screen, mark the rest stale
 *  - setData(key, fn)   optimistic edit of what's cached
 *  - clearCache()       on logout, so the next person never sees old data
 */

interface Snap<T = unknown> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
}

interface Entry {
  snap: Snap;
  at: number;
  inflight: Promise<void> | null;
  dirty: boolean;
  /** When this device last edited the cached data (setData). */
  editedAt: number;
  subs: Set<() => void>;
}

const EMPTY: Snap = { data: undefined, error: null, loading: false };
/** Opening a page refetches data older than this. */
const STALE_MS = 5_000;
/** How often what's on screen is refetched while the app is visible. */
const POLL_MS = 8_000;
const entries = new Map<string, Entry>();

function entryFor(key: string): Entry {
  let e = entries.get(key);
  if (!e) {
    e = { snap: EMPTY, at: 0, inflight: null, dirty: false, editedAt: 0, subs: new Set() };
    entries.set(key, e);
  }
  return e;
}

function publish(e: Entry, snap: Snap) {
  e.snap = snap;
  e.subs.forEach((notify) => notify());
}

function load(key: string): Promise<void> {
  const e = entryFor(key);
  if (e.inflight) return e.inflight;

  const startedAt = Date.now();
  publish(e, { ...e.snap, loading: true });
  e.inflight = get<unknown>(key)
    .then((data) => {
      // Edited here after this request went out: its answer is older than what's shown.
      if (e.editedAt > startedAt) {
        publish(e, { ...e.snap, loading: false });
        return;
      }
      e.at = Date.now();
      publish(e, { data, error: null, loading: false });
    })
    .catch((err: unknown) => {
      publish(e, { ...e.snap, error: err instanceof Error ? err.message : "Failed to load", loading: false });
    })
    .finally(() => {
      e.inflight = null;
      // A change landed while this request was in flight: its answer may be out of date.
      if (e.dirty) {
        e.dirty = false;
        void load(key);
      }
    });
  return e.inflight;
}

export function revalidate(prefix = "") {
  // Something changed: bring the live notification up to date too.
  scheduleLiveRefresh();
  for (const [key, e] of entries) {
    if (!key.startsWith(prefix)) continue;
    if (e.subs.size === 0) {
      e.at = 0; // nobody's looking: refetch next time it is
    } else if (e.inflight) {
      e.dirty = true;
    } else {
      void load(key);
    }
  }
}

export function setData<T>(key: string, update: (data: T) => T) {
  const e = entries.get(key);
  if (e?.snap.data === undefined) return;
  e.editedAt = Date.now();
  publish(e, { ...e.snap, data: update(e.snap.data as T) });
}

export function clearCache() {
  for (const e of entries.values()) {
    e.at = 0;
    e.dirty = false;
    publish(e, EMPTY);
  }
}

export function useApi<T>(key: string) {
  const e = entryFor(key);
  const subscribe = useCallback(
    (notify: () => void) => {
      e.subs.add(notify);
      return () => void e.subs.delete(notify);
    },
    [e],
  );
  const snap = useSyncExternalStore(
    subscribe,
    () => e.snap,
    () => EMPTY,
  ) as Snap<T>;

  useEffect(() => {
    if (e.snap.data === undefined || Date.now() - e.at > STALE_MS) void load(key);
  }, [e, key]);

  return {
    data: snap.data,
    error: snap.error,
    /** True only for the first load; a background refresh keeps showing the old data. */
    loading: snap.data === undefined && !snap.error,
    reload: useCallback(() => load(key), [key]),
  };
}

/** Refetches what is on screen; with a minimum age, only what is older than that. */
function refreshVisible(minAge = 0) {
  if (document.visibilityState !== "visible") return;
  for (const [key, e] of entries) {
    if (e.subs.size > 0 && !e.inflight && Date.now() - e.at >= minAge) void load(key);
  }
}

if (typeof document !== "undefined") {
  // Coming back to the app (switching tabs, unlocking the phone, back online): refresh at once.
  document.addEventListener("visibilitychange", () => refreshVisible(1_000));
  window.addEventListener("focus", () => refreshVisible(1_000));
  window.addEventListener("online", () => refreshVisible());
  // While it is open, keep what's on screen in step with other devices.
  setInterval(() => refreshVisible(POLL_MS - 500), POLL_MS);
}
