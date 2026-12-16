import type { Config } from "tailwindcss";

// Colours come from the Jade Pebble tokens in globals.css, so utilities such as
// `text-n-500` or `bg-surface` always follow the design system.
const ramp = (name: string) =>
  Object.fromEntries([100, 200, 300, 400, 500, 600, 700, 800, 900].map((n) => [n, `var(--color-${name}-${n})`]));

export default {
  // Hover styles only on real pointers, so tapped links on phones don't stay highlighted.
  future: { hoverOnlyWhenSupported: true },
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--color-bg)",
        surface: "var(--color-surface)",
        sunken: "var(--color-sunken)",
        line: "var(--color-border)",
        "on-accent": "var(--color-on-accent)",
        ink: "var(--color-text)",
        divider: "var(--color-divider)",
        accent: { DEFAULT: "var(--color-accent)", ...ramp("accent") },
        // Money out: grey-teal in both themes.
        spend: { DEFAULT: "var(--color-accent-2)", ...ramp("accent-2") },
        // Something is wrong or over (errors, overdue, past a limit).
        danger: "var(--color-danger)",
        n: ramp("neutral"),
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
        display: ["var(--font-space)", "Space Grotesk", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
