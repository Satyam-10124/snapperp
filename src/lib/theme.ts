// Light / dark theme. Order: saved choice → Telegram's theme → the OS setting.
export type Theme = "light" | "dark";
const KEY = "snapperp_theme_v1";

export function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* ignore */
  }
  const tg = (window as unknown as { Telegram?: { WebApp?: { colorScheme?: string } } }).Telegram?.WebApp?.colorScheme;
  if (tg === "dark" || tg === "light") return tg;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: Theme, persist = false) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#1C1511" : "#F1ECFF");
  if (persist) {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* ignore */
    }
  }
}

export function hasSavedTheme(): boolean {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark";
  } catch {
    return false;
  }
}
