/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
    extend: {
      colors: {
        "ground": "rgb(var(--c-ground) / <alpha-value>)",
        "card": "rgb(var(--c-card) / <alpha-value>)",
        "night": "rgb(var(--c-night) / <alpha-value>)",
        "ink": "rgb(var(--c-ink) / <alpha-value>)",
        "muted": "rgb(var(--c-muted) / <alpha-value>)",
        "lilac": "rgb(var(--c-lilac) / <alpha-value>)",
        "lilac-deep": "rgb(var(--c-lilac-deep) / <alpha-value>)",
        "aqua": "rgb(var(--c-aqua) / <alpha-value>)",
        "lemon": "rgb(var(--c-lemon) / <alpha-value>)",
        "long": "rgb(var(--c-long) / <alpha-value>)",
        "long-tint": "rgb(var(--c-long-tint) / <alpha-value>)",
        "long-ink": "rgb(var(--c-long-ink) / <alpha-value>)",
        "short": "rgb(var(--c-short) / <alpha-value>)",
        "short-tint": "rgb(var(--c-short-tint) / <alpha-value>)",
        "short-ink": "rgb(var(--c-short-ink) / <alpha-value>)",
        "ice": "rgb(var(--c-ice) / <alpha-value>)",
        "honey": "rgb(var(--c-honey) / <alpha-value>)",
        "peach": "rgb(var(--c-peach) / <alpha-value>)",
        "line": "rgb(var(--c-line) / <alpha-value>)",
      },
      fontFamily: {
        display: ['"Fredoka"', "ui-rounded", "system-ui", "sans-serif"],
        body: ['"Nunito"', "system-ui", "sans-serif"],
        mono: ['"Space Mono"', "ui-monospace", "monospace"],
      },
      borderRadius: {
        blob: "26px",
      },
    },
  },
  plugins: [],
};
