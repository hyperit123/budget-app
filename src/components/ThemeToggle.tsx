"use client";

import { useEffect, useState } from "react";
import { Icon } from "./ui";

type Theme = "light" | "dark";

/** Page colours behind the browser chrome, kept in step with --color-bg in globals.css. */
const CHROME: Record<Theme, string> = { light: "#f1f2ef", dark: "#111410" };

/**
 * Light / dark switch. Starts on the system setting; once pressed, the choice is remembered.
 * `labelled` shows both options side by side (the sidebar); otherwise it is one icon button.
 */
export default function ThemeToggle({ className = "", labelled = false }: { className?: string; labelled?: boolean }) {
  // Unknown until mounted: the page's theme is set before React runs (see layout.tsx).
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  function choose(next: Theme) {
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

  if (labelled) {
    return (
      <div role="group" aria-label="Theme" className={`seg ${className}`}>
        {(["light", "dark"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={theme === t}
            onClick={() => choose(t)}
            className="seg-opt flex-1 !text-[13px]"
          >
            <Icon name={t === "light" ? "sun" : "moon"} className="text-base" />
            {t === "light" ? "Light" : "Dark"}
          </button>
        ))}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => choose(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`btn btn-ghost btn-icon !text-n-500 hover:!text-accent ${className}`}
    >
      <Icon name={dark ? "sun" : "moon"} className="text-[20px]" />
    </button>
  );
}
