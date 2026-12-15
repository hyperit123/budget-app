"use client";

import { useEffect, useState } from "react";
import { todayLocal } from "./format";

/** How often to look at the clock as well, in case a timer was held up while the computer slept. */
const CHECK_MS = 60_000;

/**
 * Today's date ("YYYY-MM-DD", local time) that moves on by itself: just after midnight,
 * when the page comes back into view, and once a minute. Figures built on it (the pay
 * period, the month, days left) start over on their own on pay day or the 1st.
 */
export function useToday() {
  const [today, setToday] = useState(() => todayLocal());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => setToday(todayLocal()); // same string: React skips the re-render
    const untilMidnight = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(() => {
        check();
        untilMidnight();
      }, next.getTime() - now.getTime());
    };
    untilMidnight();
    const every = setInterval(check, CHECK_MS);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(timer);
      clearInterval(every);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
    };
  }, []);

  return today;
}
