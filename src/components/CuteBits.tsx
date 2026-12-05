// Cute layer: theme toggle, Ted's speech bubble, sticker book (achievements), outfit wardrobe.
// Everything is cosmetic and derived from real state. No points, tokens or fake rewards.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { applyTheme, hasSavedTheme, initialTheme, type Theme } from "../lib/theme";
import type { DbSnapRecord } from "../lib/api";
import { getLevelInfo } from "../lib/paper-engine";
import Teddy, { OUTFITS, type TeddyMood } from "./Teddy";

/* ── Theme toggle: sun ↔ moon ──────────────────────────────────── */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => initialTheme());
  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    if (hasSavedTheme()) return;
    const tg = (window as unknown as { Telegram?: { WebApp?: { colorScheme?: string; onEvent?: (e: string, cb: () => void) => void; offEvent?: (e: string, cb: () => void) => void } } }).Telegram?.WebApp;
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const sync = () => {
      if (!hasSavedTheme()) setTheme(initialTheme());
    };
    tg?.onEvent?.("themeChanged", sync);
    mq?.addEventListener?.("change", sync);
    return () => {
      tg?.offEvent?.("themeChanged", sync);
      mq?.removeEventListener?.("change", sync);
    };
  }, []);
  const toggle = () =>
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      applyTheme(next, true);
      return next;
    });
  return { theme, toggle };
}

export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const dark = theme === "dark";
  return (
    <button
      onClick={onToggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Day mode" : "Night mode"}
      className="w-9 h-9 rounded-full bg-card sticker-sm press flex items-center justify-center overflow-hidden"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={{ y: 14, rotate: -40, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          exit={{ y: -14, rotate: 40, opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="block"
        >
          {dark ? (
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="#FFE45C" stroke="#2B2118" strokeWidth="1.8" strokeLinejoin="round" />
              <circle cx="11" cy="13" r="1" fill="#2B2118" />
              <circle cx="15" cy="15.5" r="1" fill="#2B2118" />
              <path d="M18.5 3.5l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z" fill="#97FCE4" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <g stroke="#2B2118" strokeWidth="1.8" strokeLinecap="round">
                <path d="M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7" />
              </g>
              <circle cx="12" cy="12" r="5.6" fill="#FFE45C" stroke="#2B2118" strokeWidth="1.8" />
              <path d="M9.8 12.6q2.2 2 4.4 0" stroke="#2B2118" strokeWidth="1.5" fill="none" strokeLinecap="round" />
              <circle cx="10" cy="10.8" r=".9" fill="#2B2118" />
              <circle cx="14" cy="10.8" r=".9" fill="#2B2118" />
            </svg>
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

/* ── Ted's speech bubble ───────────────────────────────────────── */
const MOOD_LINES: Record<TeddyMood, string[]> = {
  idle: ["Pick a thick wall 🧱", "Small size, big lessons 🐾", "Stop first, then dream 🛡️"],
  happy: ["Honey secured! 🍯", "Plan worked. Again? 🐻"],
  guard: ["I'm guarding your stop 🛡️", "Ratchet's watching 👀"],
  hype: ["Streak mode! Stay chill 😎", "Hot paws. Same size 🔥"],
  sad: ["Stops hit = plan worked 💜", "Breather, then back 🍵"],
  rich: ["Big day. Bank some 🍯"],
};
const TAP_TIPS = [
  "Walls can vanish. Stops can't 🛡️",
  "Thin wall? Skip it 👋",
  "BE lock = free trade 🔒",
  "3 practice wins unlock real 🐾",
  "Bear in mind: never risk rent 🐻",
];

export function TalkingTed({
  mood,
  outfit,
  size = 46,
  onClick,
}: {
  mood: TeddyMood;
  outfit: Parameters<typeof Teddy>[0]["outfit"];
  size?: number;
  onClick?: () => void;
}) {
  const [line, setLine] = useState<string | null>(null);
  const timer = useRef<number>();
  const tip = useRef(0);
  const say = (s: string) => {
    setLine(s);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLine(null), 3200);
  };
  const mountedAt = useRef(Date.now());
  useEffect(() => {
    // Mood flips as the session loads; only talk about real changes after that.
    if (Date.now() - mountedAt.current < 5000) return;
    const pool = MOOD_LINES[mood];
    say(pool[Math.floor(Math.random() * pool.length)]);
  }, [mood]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div className="relative">
      <motion.button
        whileTap={{ scale: 0.88, rotate: -6 }}
        onClick={() => {
          say(TAP_TIPS[tip.current++ % TAP_TIPS.length]);
          onClick?.();
        }}
        className="bg-transparent border-0 p-0 block"
        aria-label="Ted, tap for a tip"
      >
        <Teddy size={size} mood={mood} outfit={outfit} className="animate-float" />
      </motion.button>
      <AnimatePresence>
        {line && (
          <motion.div
            role="status"
            initial={{ opacity: 0, scale: 0.6, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ type: "spring", stiffness: 420, damping: 22 }}
            style={{ originX: 0, originY: 0 }}
            className="absolute left-2 top-[calc(100%+6px)] z-40 whitespace-nowrap bg-card text-ink rounded-[14px] border-2 border-ink shadow-[3px_3px_0_rgb(var(--c-shadow))] px-2.5 py-1 font-display font-semibold text-[12.5px]"
          >
            <span className="absolute -top-[7px] left-4 w-3 h-3 bg-card border-l-2 border-t-2 border-ink rotate-45" />
            {line}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Sticker book: achievements from real history ──────────────── */
type Sticker = { id: string; emoji: string; name: string; how: string; got: boolean; bg: string };

export function stickersFor(
  closed: DbSnapRecord[],
  xp: number,
  bestStreak: number,
  totalClosed: number,
  totalWins: number,
): Sticker[] {
  const lv = getLevelInfo(xp).level;
  const wins = closed.filter((s) => s.pnlUsd > 0);
  const closedCount = Math.max(closed.length, totalClosed);
  return [
    { id: "first", emoji: "🐾", name: "First Paw", how: "Close your first snap", got: closedCount >= 1, bg: "bg-lilac" },
    { id: "win", emoji: "🍯", name: "Honey Pot", how: "Win a snap", got: wins.length >= 1 || totalWins >= 1, bg: "bg-lemon" },
    { id: "tp", emoji: "🎯", name: "Bullseye", how: "Hit a take-profit", got: closed.some((s) => s.reason === "TP_HIT"), bg: "bg-long-tint" },
    { id: "be", emoji: "🔒", name: "Free Ride", how: "Lock a breakeven ratchet", got: closed.some((s) => s.beLocked), bg: "bg-aqua" },
    { id: "stop", emoji: "🛡️", name: "Plan Keeper", how: "Let a stop do its job", got: closed.some((s) => s.reason === "SL_HIT"), bg: "bg-ice" },
    { id: "streak", emoji: "🔥", name: "Hot Paws", how: "3-win streak", got: bestStreak >= 3, bg: "bg-peach" },
    { id: "ten", emoji: "🧸", name: "Regular", how: "Close 10 snaps", got: closedCount >= 10, bg: "bg-lilac-deep" },
    { id: "both", emoji: "↕️", name: "Both Ways", how: "Win a long and a short", got: wins.some((s) => s.side === "LONG") && wins.some((s) => s.side === "SHORT"), bg: "bg-short-tint" },
    { id: "verified", emoji: "✅", name: "On-chain", how: "Verified real Hyperliquid win", got: wins.some((s) => s.mode === "LIVE" && s.verified), bg: "bg-long-tint" },
    { id: "lv3", emoji: "🎧", name: "Sniper", how: "Reach level 3", got: lv >= 3, bg: "bg-aqua" },
    { id: "lv5", emoji: "👑", name: "HyperWhale", how: "Reach level 5", got: lv >= 5, bg: "bg-lemon" },
    { id: "night", emoji: "🌙", name: "Night Owl", how: "Close a snap after midnight", got: closed.some((s) => { const h = new Date(s.closedAt ?? 0).getHours(); return h < 5; }), bg: "bg-lilac" },
  ];
}

/** Earned stickers never disappear: history from the server is capped, so remember what was earned. */
function useEarned(userId: string | undefined, fresh: string[]) {
  const key = `snapperp_stickers_${userId ?? "guest"}`;
  let saved: string[] = [];
  try {
    saved = JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    /* ignore */
  }
  const all = Array.from(new Set([...saved, ...fresh]));
  useEffect(() => {
    try {
      if (all.length > saved.length) localStorage.setItem(key, JSON.stringify(all));
    } catch {
      /* ignore */
    }
  });
  return new Set(all);
}

export function StickerBook({
  closed,
  xp,
  userId,
  bestStreak,
  totalClosed,
  totalWins,
}: {
  closed: DbSnapRecord[];
  xp: number;
  userId?: string;
  bestStreak: number;
  totalClosed: number;
  totalWins: number;
}) {
  const raw = stickersFor(closed, xp, bestStreak, totalClosed, totalWins);
  const earned = useEarned(userId, raw.filter((s) => s.got).map((s) => s.id));
  const list = raw.map((s) => ({ ...s, got: earned.has(s.id) }));
  const got = list.filter((s) => s.got).length;
  const lv = getLevelInfo(xp).level;
  return (
    <div className="bg-card rounded-blob sticker p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="font-display font-bold text-[18px]">Sticker book</div>
        <span className="chip bg-lemon">{got}/{list.length}</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {list.map((s, i) => (
          <motion.div
            key={s.id}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: i * 0.03 }}
            title={`${s.name}: ${s.how}`}
            className={`flex flex-col items-center gap-0.5 text-center rounded-[16px] border-2 px-1 py-2 ${
              s.got ? `${s.bg} border-ink shadow-[2px_2px_0_rgb(var(--c-shadow))] rotate-[-2deg] even:rotate-[2deg]` : "border-dashed border-ink/25"
            }`}
          >
            <span className={`text-[24px] leading-none ${s.got ? "" : "grayscale opacity-30"}`}>{s.got ? s.emoji : "?"}</span>
            <span className={`text-[10px] font-black leading-tight ${s.got ? "" : "text-muted"}`}>{s.name}</span>
          </motion.div>
        ))}
      </div>
      <div className="text-[11px] font-bold text-muted">Stickers are bragging rights only, earned from your own closed snaps.</div>

      <div className="pt-1 border-t-2 border-dashed border-ink/15">
        <div className="font-display font-bold text-[15px] pt-2 pb-1.5">Ted's wardrobe</div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {OUTFITS.map((o) => {
            const open = lv >= o.level;
            return (
              <div
                key={o.outfit}
                className={`shrink-0 w-[74px] flex flex-col items-center gap-1 rounded-[16px] border-2 py-2 ${open ? "border-ink bg-ground" : "border-dashed border-ink/25"}`}
              >
                <div className={open ? "" : "grayscale opacity-35"}>
                  <Teddy size={42} mood={open ? "happy" : "idle"} outfit={o.outfit} />
                </div>
                <span className="text-[9.5px] font-black text-center leading-tight px-1">{open ? o.name : `Lv ${o.level}`}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
