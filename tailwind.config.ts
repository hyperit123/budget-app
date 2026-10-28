import type { Config } from "tailwindcss";

// Colours come from the Jade Paper tokens in globals.css, so utilities such as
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
        ink: "var(--color-text)",
        divider: "var(--color-divider)",
        accent: { DEFAULT: "var(--color-accent)", ...ramp("accent") },
        n: ramp("neutral"),
      },
      fontFamily: {
        sans: ["var(--font-hanken)", "Hanken Grotesk", "system-ui", "sans-serif"],
        serif: ["var(--font-newsreader)", "Newsreader", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
