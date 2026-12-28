import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--c-ink) / <alpha-value>)",
        paper: "rgb(var(--c-paper) / <alpha-value>)",
        card: "rgb(var(--c-card) / <alpha-value>)",
        line: "rgb(var(--c-line) / <alpha-value>)",
        muted: "rgb(var(--c-muted) / <alpha-value>)",
        amber: "rgb(var(--c-amber) / <alpha-value>)",
        escalate: "rgb(var(--c-escalate) / <alpha-value>)",
        resolved: "rgb(var(--c-resolved) / <alpha-value>)",
        ladder: "rgb(var(--c-ladder) / <alpha-value>)",
        verify: "rgb(var(--c-verify) / <alpha-value>)",
        sev: {
          low: "rgb(var(--c-sev-low) / <alpha-value>)",
          mod: "rgb(var(--c-sev-mod) / <alpha-value>)",
          high: "rgb(var(--c-sev-high) / <alpha-value>)",
          crit: "rgb(var(--c-sev-crit) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
export default config;
