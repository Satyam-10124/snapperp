// Game layer on top of real trading data: levels, quests, wall HP, the battle lane, XP pops.
// Every number shown here comes from real state (XP, closed snaps, order-book imbalance, live price).
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import { getLevelInfo } from "../lib/paper-engine";
import type { DbSnapRecord } from "../lib/api";
import Teddy from "./Teddy";

/* ── Level chip with XP bar (header) ───────────────────────────── */
export function LevelChip({ xp, onClick }: { xp: number; onClick?: () => void }) {
  const lv = getLevelInfo(xp);
  return (
    <button
      onClick={onClick}
      className="ml-auto flex items-center gap-1.5 bg-lemon rounded-full border-2 border-ink pl-1 pr-2 py-0.5 press shrink-0"
      aria-label={`Level ${lv.level} ${lv.tier}, ${xp} XP, ${lv.progressPct}% to next level`}
      title={`${lv.tier} · ${xp} XP`}
    >
      <span className="text-[9.5px] font-black text-ink/70 pl-1">LV</span>
      <span className="w-6 h-6 rounded-full bg-night text-lemon font-display font-bold text-[12px] flex items-center justify-center">
        {lv.level}
      </span>
      <span className="w-12 h-2 rounded-full bg-card border border-ink overflow-hidden">
        <span className="block h-full bg-long" style={{ width: `${lv.progressPct}%` }} />
      </span>
    </button>
  );
}

/* ── Daily quests (derived from today's real trades) ───────────── */
const t0 = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** One compact row: daily win ring + quest pips. Keeps the snap button above the fold on phones. */
export function QuestHUD({ closed, streak, bare = false }: { closed: DbSnapRecord[]; streak: number; bare?: boolean }) {
  const [open, setOpen] = useState(false);
  const today = closed.filter((s) => (s.closedAt ?? 0) >= t0());
  const wins = Math.min(today.filter((s) => s.pnlUsd > 0).length, 3);
  const quests = questList(today);
  const doneQ = quests.filter((q) => q.done >= q.goal).length;
  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`w-full flex items-center gap-2.5 text-left ${bare ? "px-0.5 py-0.5" : "bg-card rounded-[16px] border-2 border-ink shadow-[2px_2px_0_rgb(var(--c-shadow))] px-2.5 py-1 press"}`}
      >
        <HoneyJar filled={wins} of={3} />
        <span className="flex-1 min-w-0">
          <span className="block font-display font-bold text-[13.5px] leading-tight truncate">
            {wins >= 3 ? "Daily goal done! 🍯" : `Win ${3 - wins} more today`}
          </span>
          <span className="block text-[10.5px] font-extrabold text-muted">{streak > 1 ? `${streak} wins in a row` : "Only wins fill the jar"}</span>
        </span>
        <span className="flex items-center gap-1 text-[11px] font-black">
          Quests
          {quests.map((q) => (
            <span key={q.id} className={`w-3 h-3 rounded-full border-2 border-ink ${q.done >= q.goal ? "bg-long" : "bg-ground"}`} />
          ))}
          <span className="text-muted">{doneQ}/3</span>
        </span>
      </button>
      {open && <DailyQuests closed={closed} />}
    </div>
  );
}

function questList(today: DbSnapRecord[]) {
  return [
    { id: "snap", label: "Close 3 snaps", done: Math.min(today.length, 3), goal: 3 },
    { id: "target", label: "Hit a target", done: today.some((s) => s.reason === "TP_HIT") ? 1 : 0, goal: 1 },
    { id: "ratchet", label: "Lock a ratchet", done: today.some((s) => s.beLocked) ? 1 : 0, goal: 1 },
  ];
}

export function DailyQuests({ closed }: { closed: DbSnapRecord[] }) {
  const quests = questList(closed.filter((s) => (s.closedAt ?? 0) >= t0()));
  return (
    <div className="flex flex-wrap gap-1.5 pt-2" aria-label="Daily quests">
      {quests.map((q) => {
        const ok = q.done >= q.goal;
        return (
          <div
            key={q.id}
            className={`flex items-center gap-1.5 rounded-[12px] border-2 border-ink px-2.5 py-1.5 text-[11.5px] font-extrabold ${
              ok ? "bg-long-tint text-long-ink" : "bg-card text-ink"
            }`}
          >
            <span className={`w-4 h-4 rounded-full border-2 border-ink flex items-center justify-center text-[9px] ${ok ? "bg-long" : "bg-ground"}`}>
              {ok ? "✓" : ""}
            </span>
            {q.label}
            <span className="text-muted">{Math.min(q.done, q.goal)}/{q.goal}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ── Wall HP: how strong the wall Ted is trading off is ────────── */
export function WallHP({ compositeWallPct, side }: { compositeWallPct: number; side: "LONG" | "SHORT" }) {
  const hp = Math.max(8, Math.min(100, Math.round(Math.abs(compositeWallPct) * 2)));
  const segs = 10;
  const filled = Math.round((hp / 100) * segs);
  const isLong = side === "LONG";
  return (
    <div className="flex items-center gap-2" aria-label={`Wall HP ${hp} of 100`}>
      <span className="text-[10.5px] font-black whitespace-nowrap">{isLong ? "BID WALL" : "ASK WALL"} HP</span>
      <div className="flex-1 flex gap-[3px]">
        {Array.from({ length: segs }).map((_, i) => (
          <span
            key={i}
            className={`flex-1 h-3 rounded-[3px] border border-ink ${i < filled ? (isLong ? "bg-long" : "bg-short") : "bg-ground"}`}
          />
        ))}
      </div>
      <span className="font-mono text-[11px] font-bold w-8 text-right">{hp}</span>
    </div>
  );
}

/* ── Battle lane: stop (danger) ← entry → target (treasure), Ted rides the live price ── */
export function BattleLane({
  isLong,
  entry,
  sl,
  tp,
  be,
  px,
  beLocked,
}: {
  isLong: boolean;
  entry: number;
  sl: number;
  tp: number;
  be?: number;
  px: number;
  beLocked?: boolean;
}) {
  // progress 0 = stop, 1 = target, in the trade's direction
  const pos = (v: number) => {
    const p = isLong ? (v - sl) / (tp - sl) : (sl - v) / (sl - tp);
    return Math.max(0, Math.min(1, p));
  };
  const pNow = pos(px);
  const pEntry = pos(entry);
  const pBe = be ? pos(be) : null;
  const toTarget = Math.round(pNow * 100);
  const winning = pNow >= pEntry;
  return (
    <div className="pt-1" aria-label={`Price is ${toTarget}% of the way from stop to target`}>
      <div className="flex justify-between text-[10.5px] font-black mb-1">
        <span className="text-short-ink">☠ STOP</span>
        <span className="text-muted">{toTarget}% to target</span>
        <span className="text-long-ink">TARGET 🍯</span>
      </div>
      <div className="relative h-7">
        <div className="absolute inset-x-0 top-2.5 h-3 rounded-full border-2 border-ink overflow-hidden flex">
          <div className="bg-short-tint" style={{ width: `${pEntry * 100}%` }} />
          <div className="flex-1 bg-long-tint" />
        </div>
        <motion.div
          className={`absolute top-2.5 h-3 rounded-full ${winning ? "bg-long" : "bg-short"}`}
          style={{ left: `${Math.min(pEntry, pNow) * 100}%` }}
          animate={{ width: `${Math.abs(pNow - pEntry) * 100}%` }}
          transition={{ type: "spring", stiffness: 160, damping: 22 }}
        />
        <div className="absolute top-1 w-0.5 h-6 bg-ink" style={{ left: `${pEntry * 100}%` }} title="Entry" />
        {pBe != null && (
          <div
            className={`absolute top-0.5 -translate-x-1/2 text-[10px] ${beLocked ? "" : "opacity-50"}`}
            style={{ left: `${pBe * 100}%` }}
            title="Break-even ratchet"
          >
            🔒
          </div>
        )}
        <motion.div
          className="absolute -top-1 -translate-x-1/2"
          animate={{ left: `${pNow * 100}%` }}
          transition={{ type: "spring", stiffness: 160, damping: 22 }}
        >
          <Teddy size={26} mood={winning ? "hype" : "guard"} />
        </motion.div>
      </div>
    </div>
  );
}

/* ── XP pop + level-up celebration (watches real XP) ───────────── */
export function XpWatcher({ xp }: { xp: number | undefined }) {
  const prev = useRef<number | undefined>(undefined);
  const [pop, setPop] = useState<{ id: number; gain: number } | null>(null);
  const [levelUp, setLevelUp] = useState<{ level: number; tier: string } | null>(null);

  useEffect(() => {
    if (xp == null) return;
    const before = prev.current;
    prev.current = xp;
    if (before == null || xp <= before) return;
    setPop({ id: Date.now(), gain: xp - before });
    const a = getLevelInfo(before);
    const b = getLevelInfo(xp);
    if (b.level > a.level) {
      setLevelUp({ level: b.level, tier: b.tier });
      confetti({ particleCount: 140, spread: 100, origin: { y: 0.6 }, colors: ["#FFE45C", "#3DDC97", "#97FCE4", "#FF7A7A"] });
    }
  }, [xp]);

  useEffect(() => {
    if (!pop) return;
    const id = window.setTimeout(() => setPop(null), 1600);
    return () => window.clearTimeout(id);
  }, [pop]);

  return (
    <>
      <AnimatePresence>
        {pop && (
          <motion.div
            key={pop.id}
            className="fixed left-1/2 top-24 z-40 -translate-x-1/2 bg-lemon border-[2.5px] border-ink rounded-full px-4 py-1.5 font-display font-bold text-lg shadow-[4px_4px_0_rgb(var(--c-shadow))] pointer-events-none"
            initial={{ y: 20, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -30, opacity: 0 }}
          >
            +{pop.gain} XP
          </motion.div>
        )}
      </AnimatePresence>
      {levelUp && (
        <div className="fixed inset-0 z-50 bg-night/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Level up">
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-[340px] bg-ground rounded-[28px] sticker p-6 flex flex-col items-center gap-3 text-center"
          >
            <div className="text-[12px] font-black tracking-widest text-muted">LEVEL UP</div>
            <div className="w-20 h-20 rounded-full bg-lemon border-[3px] border-ink flex items-center justify-center font-display font-bold text-4xl shadow-[4px_4px_0_rgb(var(--c-shadow))]">
              {levelUp.level}
            </div>
            <Teddy size={80} mood="rich" />
            <h2 className="m-0 font-display font-bold text-2xl">You're a {levelUp.tier}!</h2>
            <p className="m-0 text-sm font-semibold text-muted">Ted is proud. Keep your stops tight and your streak alive.</p>
            <button onClick={() => setLevelUp(null)} className="w-full h-12 rounded-[16px] bg-lemon sticker press font-display font-bold">
              Let's go
            </button>
          </motion.div>
        </div>
      )}
    </>
  );
}

/* ── Honey jar: fills with today's wins ────────────────────────── */
export function HoneyJar({ filled, of, size = 30 }: { filled: number; of: number; size?: number }) {
  const pct = Math.max(0, Math.min(1, filled / of));
  const h = 17 * pct;
  const clip = `jar${useId().replace(/:/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
      <defs>
        <clipPath id={clip}>
          <rect x="5" y="9" width="18" height="17" rx="5" />
        </clipPath>
      </defs>
      <rect x="5" y="9" width="18" height="17" rx="5" fill="rgb(var(--c-ground))" />
      <g clipPath={`url(#${clip})`}>
        <rect x="4" y={26 - h} width="20" height={h + 1} fill="#FFC83D" style={{ transition: "all .5s ease" }} />
        {pct > 0 && <path d={`M4 ${26 - h} q3 2.5 6 0 t6 0 t6 0 t6 0`} fill="#FFE45C" />}
      </g>
      <rect x="5" y="9" width="18" height="17" rx="5" fill="none" stroke="rgb(var(--c-line))" strokeWidth="2" />
      <rect x="7" y="4.5" width="14" height="5.5" rx="2" fill="#C98F5A" stroke="rgb(var(--c-line))" strokeWidth="2" />
      <path d="M10 15.5v4" stroke="#fff" strokeOpacity=".7" strokeWidth="2" strokeLinecap="round" />
      {pct >= 1 && <text x="14" y="21.5" textAnchor="middle" fontSize="8">🐝</text>}
    </svg>
  );
}
