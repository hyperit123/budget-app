"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Runs an async action, tracking whether it is pending and what went wrong. */
export function useAction<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  const [state, setState] = useState<{ pending: boolean; error: string | null }>({ pending: false, error: null });
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });

  const run = useCallback(async (...args: A) => {
    setState({ pending: true, error: null });
    try {
      await latest.current(...args);
      setState({ pending: false, error: null });
      return true;
    } catch (err) {
      setState({ pending: false, error: err instanceof Error ? err.message : "Something went wrong" });
      return false;
    }
  }, []);

  return { ...state, run };
}

/** Live match of a CSS media query; false while rendering on the server. */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", notify);
      return () => mq.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The rendered width of an element, kept current as it resizes. */
export function useElementWidth<T extends HTMLElement>(fallback = 320) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth || fallback);
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width) || fallback));
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);

  return [ref, width] as const;
}
