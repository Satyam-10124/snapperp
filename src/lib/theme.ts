// Light / Night-Sky Dark theme helper (defaults to saved choice, then light).
export type Theme = "light" | "dark";
const KEY = "snapperp_theme_v1";

export function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore
  }
  const tg = (window as unknown as { Telegram?: { WebApp?: { colorScheme?: string } } }).Telegram?.WebApp?.colorScheme;
  if (tg === "dark" || tg === "light") return tg;
  return "light";
}

export function applyTheme(theme: Theme, persist = false): void {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#10132A" : "#F1ECFF");
  if (persist) {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // ignore
    }
  }
}
