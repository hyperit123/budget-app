"use client";

import { useEffect, useState } from "react";
import { Icon } from "./ui";

type Theme = "light" | "dark";

/** Page colours behind the browser chrome, kept in step with --color-bg in globals.css. */
const CHROME: Record<Theme, string> = { light: "#f3efe6", dark: "#0f1613" };

/** Light or dark button. Starts on the system setting; once pressed, the choice is remembered. */
export default function ThemeToggle({ className = "", labelled = false }: { className?: string; labelled?: boolean }) {
  // Unknown until mounted: the page's theme is set before React runs (see layout.tsx).
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", CHROME[next]);
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* storage can be blocked; the choice then lasts until the tab closes */
    }
    setTheme(next);
  }

  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={
        labelled
          ? `btn btn-secondary !px-2.5 !py-1.5 !text-[12.5px] !text-n-400 ${className}`
          : `btn btn-ghost btn-icon !text-n-500 hover:!text-accent ${className}`
      }
    >
      <Icon name={dark ? "sun" : "moon"} className={labelled ? "text-base" : "text-[20px]"} />
      {labelled && (dark ? "Light mode" : "Dark mode")}
    </button>
  );
}
