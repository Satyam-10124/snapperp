// Hoodie Ted social layer: Instagram-style "Fresh Snaps" win story ring + 1.4s "Ted's on it" snap celebration.
// 100% driven by real SQLite/on-chain snaps (no fake data, zero emoji slop).
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import HoodieTed, { TealScene } from "./HoodieTed";
import CoinBuddy from "./CoinBuddy";
import type { DbSnapRecord } from "../lib/api";

const money = (n: number) => `${n >= 0 ? "+" : "-"}$${Math.abs(n).toFixed(2)}`;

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
    <div className="px-4 sm:px-5 lg:px-0 pt-1 pb-0.5">
      <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 -mx-1 px-1" aria-label="Recent winning snaps">
        <button type="button" onClick={onOpenMine} className="shrink-0 w-[62px] flex flex-col items-center gap-1 press">
          <span className="relative w-[56px] h-[56px] rounded-full border-[2.5px] border-dashed border-ink/40 flex items-center justify-center bg-white">
            <HoodieTed pose="sit" size={38} />
            <span className="absolute -right-0.5 -bottom-0.5 w-5 h-5 rounded-full bg-lemon border-2 border-[#16122B] text-[#16122B] text-[12px] font-black leading-none flex items-center justify-center">
              {myLast ? "+" : "+"}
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
            className="shrink-0 w-[62px] flex flex-col items-center gap-1 press"
          >
            <span className="relative w-[56px] h-[56px] flex items-center justify-center">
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
                <CoinBuddy symbol={s.symbol} category="crypto" mood="happy" size={44} />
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

/** 1.4s micro-celebration overlay right after executing a trade: Hoodie Ted grabs his phone. */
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
