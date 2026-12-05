// Hoodie Ted social layer: Deep-teal home hero + Instagram-style "Fresh Snaps" win ring + 1.45s "Ted's on it" celebration.
// 100% driven by live market data & real SQLite/on-chain snaps.
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import HoodieTed, { Pip, TealScene, type TedPose, type TeddyOutfit } from "./HoodieTed";
import CoinBuddy from "./CoinBuddy";
import type { DbSnapRecord } from "../lib/api";
import type { MarketWallSnapshot } from "../lib/wall-scanner";

const money = (n: number) => `${n >= 0 ? "+" : "-"}$${Math.abs(n).toFixed(2)}`;

/** Generates Ted's real-time status line from live open positions or top A+ setups. */
export function buildTedHeroStatus({
  markets,
  openPositionLabel,
  openPositionPnl,
  handle,
}: {
  markets: MarketWallSnapshot[];
  openPositionLabel?: string | null;
  openPositionPnl?: number;
  handle?: string;
}): { pose: TedPose; text: string } {
  if (openPositionLabel) {
    return {
      pose: "phone",
      text: `Guarding ${openPositionLabel} (${money(openPositionPnl || 0)}). Stops active.`,
    };
  }
  const aPlus = markets.filter((m) => !m.blocked && m.isAPlus);
  if (!markets.length) return { pose: "detect", text: "Scanning 45 live order books across 5 venues…" };
  if (aPlus.length === 0) {
    return { pose: "zen", text: "Quiet tape right now. Swipe Top Feed or wait for the next A+ wall." };
  }
  const best = aPlus[0];
  const name = handle && !handle.startsWith("Ted_") && !handle.startsWith("Cub_") ? handle.split(/[._ ]/)[0] : "Trader";
  return {
    pose: "detect",
    text: `${name}: ${aPlus.length} A+ setups live. ${best.symbol} ${best.side} leads at score ${best.pillarScore ?? 0}.`,
  };
}

/** Compact deep-teal Hoodie Ted hero card with live status + Pip's Daily Win Jar. */
export function TealHero({
  pose,
  text,
  outfit = "none",
  winsToday,
  goal = 3,
  onJar,
}: {
  pose: TedPose;
  text: string;
  outfit?: TeddyOutfit;
  winsToday: number;
  goal?: number;
  onJar: () => void;
}) {
  const pct = Math.min(1, winsToday / Math.max(1, goal));
  return (
    <div className="px-4 sm:px-5 lg:px-0 pt-1 pb-1">
      <div className="relative h-[126px] rounded-[24px] border-[2.5px] border-ink overflow-hidden shadow-[4px_4px_0_#16122b]">
        <TealScene cx={0.25} cy={0.7} rings={7} />
        <div className="absolute left-1 -bottom-2 bob">
          <HoodieTed pose={pose} size={106} outfit={outfit} />
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={text}
            initial={{ opacity: 0, y: 5, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22 }}
            role="status"
            className="absolute left-[114px] right-3 top-2.5 bg-white text-[#16122B] border-2 border-[#16122B] rounded-[15px] px-2.5 py-1.5 text-[11.5px] font-extrabold leading-snug"
          >
            <span className="absolute -left-[7px] top-4 w-3 h-3 bg-white border-l-2 border-b-2 border-[#16122B] rotate-45" />
            {text}
          </motion.div>
        </AnimatePresence>
        <button
          type="button"
          onClick={onJar}
          className="absolute right-3 bottom-2.5 flex items-center gap-1.5 bg-[#0F3D36] border-2 border-[#97FCE4] rounded-full pl-1 pr-2.5 py-0.5 text-[#E9FFF9] press"
          aria-label={`Daily jar ${winsToday} of ${goal} wins`}
        >
          <Pip size={24} />
          <span className="text-[10.5px] font-black">
            {winsToday >= goal
              ? "Jar full · Claim"
              : `${goal - winsToday} win${goal - winsToday === 1 ? "" : "s"} to unlock`}
          </span>
          <span className="w-9 h-1.5 rounded-full bg-[#0A2B26] overflow-hidden border border-[#97FCE4]/60">
            <span className="block h-full bg-[#FFC83D]" style={{ width: `${pct * 100}%` }} />
          </span>
        </button>
      </div>
    </div>
  );
}

/** Instagram-style horizontal story strip of real recent winning snaps. Tapping opens that verified receipt. */
export function FreshSnaps({
  snaps,
  me,
  myLast,
  onOpen,
  onOpenMine,
}: {
  snaps: DbSnapRecord[];
  me?: string;
  myLast: DbSnapRecord | null;
  onOpen: (s: DbSnapRecord) => void;
  onOpenMine: () => void;
}) {
  const seen = new Set<string>();
  const items = snaps
    .filter((s) => s.status === "CLOSED" && s.pnlUsd > 0)
    .filter((s) => {
      const k = s.handle || s.userId;
      if (seen.has(k) || (me && s.handle === me)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 12);

  if (items.length === 0 && !myLast) return null;

  return (
    <div className="px-4 sm:px-5 lg:px-0 pt-0.5 pb-0.5">
      <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 -mx-1 px-1" aria-label="Recent winning snaps">
        <button type="button" onClick={onOpenMine} className="shrink-0 w-[60px] flex flex-col items-center gap-1 press">
          <span className="relative w-[54px] h-[54px] rounded-full border-[2.5px] border-dashed border-ink/40 flex items-center justify-center bg-white">
            <HoodieTed pose="sit" size={36} />
            <span className="absolute -right-0.5 -bottom-0.5 w-5 h-5 rounded-full bg-lemon border-2 border-[#16122B] text-[#16122B] text-[12px] font-black leading-none flex items-center justify-center">
              +
            </span>
          </span>
          <span className="text-[10px] font-black truncate w-full text-center">
            {myLast ? "My Win" : "My Snap"}
          </span>
        </button>

        {items.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onOpen(s)}
            className="shrink-0 w-[60px] flex flex-col items-center gap-1 press"
          >
            <span className="relative w-[54px] h-[54px] flex items-center justify-center">
              <span
                className="absolute inset-0 rounded-full story-ring"
                style={{
                  background:
                    s.mode === "LIVE" && s.txHash
                      ? "conic-gradient(#3DDC97,#97FCE4,#FFE45C,#3DDC97)"
                      : "conic-gradient(#FFE45C,#FFC83D,#FF9AD5,#FFE45C)",
                }}
              />
              <span className="absolute inset-[3px] rounded-full bg-white" />
              <span className="relative">
                <CoinBuddy symbol={s.symbol} category="crypto" mood="happy" size={42} />
              </span>
            </span>
            <span className="text-[10px] font-black truncate w-full text-center">
              {s.handle || "Trader"}
            </span>
            <span className="text-[9.5px] font-black text-long-ink -mt-1">{money(s.pnlUsd)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** 1.45s micro-celebration overlay right after executing a trade. */
export function SnapMoment({
  moment,
  onDone,
}: {
  moment: { symbol: string; side: "LONG" | "SHORT"; real: boolean } | null;
  onDone: () => void;
}) {
  useEffect(() => {
    if (!moment) return;
    const t = window.setTimeout(onDone, 1450);
    return () => window.clearTimeout(t);
  }, [moment, onDone]);

  return (
    <AnimatePresence>
      {moment && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B2F2A]/60 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onDone}
          role="status"
          aria-live="polite"
        >
          <motion.div
            initial={{ scale: 0.65, rotate: -5 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0.85, opacity: 0 }}
            transition={{ type: "spring", stiffness: 390, damping: 20 }}
            className="relative w-[248px] h-[248px] rounded-full border-[3px] border-[#16122B] overflow-hidden shadow-[6px_6px_0_#FFE45C] flex flex-col items-center justify-end pb-5"
          >
            <TealScene cx={0.5} cy={0.45} rings={7} />
            <div className="relative">
              <HoodieTed pose="phone" size={122} />
            </div>
            <div className="relative font-display font-bold text-[19px] text-[#FFE45C] leading-none">
              Ted&apos;s on it
            </div>
            <div className="relative text-[11.5px] font-black text-[#97FCE4] mt-1">
              {moment.symbol} {moment.side} · {moment.real ? "Live USDC" : "Practice"}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
