import type { Config } from "tailwindcss";

export default {
  // Hover styles only on real pointers, so tapped links on phones don't stay highlighted.
  future: { hoverOnlyWhenSupported: true },
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0f1115",
        panel: "#171a21",
        border: "#262b36",
        accent: "#f59e0b",
        muted: "#8b93a5",
      },
      fontFamily: {
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
