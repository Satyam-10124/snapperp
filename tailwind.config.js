/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
    extend: {
      colors: {
        ground: "#f1ecff",
        ink: "#16122b",
        muted: "#56507a",
        lilac: "#e4dbff",
        "lilac-deep": "#d4c7ff",
        aqua: "#97fce4",
        lemon: "#ffe45c",
        long: "#3ddc97",
        "long-tint": "#c3f8e2",
        "long-ink": "#146b4c",
        short: "#ff7a7a",
        "short-tint": "#ffd6d6",
        "short-ink": "#9e3a2e",
        ice: "#d2f4ff",
        honey: "#c98f5a",
        peach: "#ffe0c2",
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
