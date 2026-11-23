"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { get } from "./api";
import { scheduleLiveRefresh } from "./liveNotification";

/**
 * A tiny stale-while-revalidate cache, so moving between tabs shows the last
 * data instantly and quietly refreshes it in the background.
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
  subs: Set<() => void>;
}

const EMPTY: Snap = { data: undefined, error: null, loading: false };
const STALE_MS = 30_000;
const entries = new Map<string, Entry>();

function entryFor(key: string): Entry {
  let e = entries.get(key);
  if (!e) {
    e = { snap: EMPTY, at: 0, inflight: null, dirty: false, subs: new Set() };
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

  publish(e, { ...e.snap, loading: true });
  e.inflight = get<unknown>(key)
    .then((data) => {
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
  if (e?.snap.data !== undefined) publish(e, { ...e.snap, data: update(e.snap.data as T) });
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
  const snap = useSyncExternalStore(subscribe, () => e.snap, () => EMPTY) as Snap<T>;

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

// Coming back to the tab after a while: refresh whatever is on screen.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    for (const [key, e] of entries) {
      if (e.subs.size > 0 && Date.now() - e.at > STALE_MS) void load(key);
    }
  });
}
