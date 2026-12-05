// Home of the Hoodie Ted world: the teal hero, "fresh snaps" stories, and the snap moment.
// Everything shown is real: Ted's line comes from live markets and your open trades; stories are real recent snaps.
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import HoodieTed, { Pip, TealScene, type TedPose } from "./HoodieTed";
import CoinBuddy from "./CoinBuddy";
import type { DbSnapRecord } from "../lib/api";
import type { MarketWallSnapshot } from "../lib/wall-scanner";
import type { TeddyOutfit } from "./Teddy";

const money = (n: number) => `${n >= 0 ? "+" : "-"}$${Math.abs(n).toFixed(2)}`;

/** What Ted is doing and saying right now, from real state. */
export function tedLine({
  markets,
  openSnaps,
  mids,
  tiltUntil,
  handle,
}: {
  markets: MarketWallSnapshot[];
  openSnaps: DbSnapRecord[];
  mids: Record<string, number>;
  tiltUntil: number | null;
  handle?: string;
}): { pose: TedPose; text: string } {
  if (tiltUntil && tiltUntil > Date.now()) {
    const m = Math.ceil((tiltUntil - Date.now()) / 60000);
    return { pose: "zen", text: `Two stops in a row. Breathing for ${m} more min, then back to it.` };
  }
  const open = openSnaps.find((s) => s.status === "OPEN");
  if (open) {
    const px = mids[open.symbol] || open.entryPx;
    const pnl = (open.side === "LONG" ? px - open.entryPx : open.entryPx - px) * open.size;
    return {
      pose: "phone",
      text: `Guarding your ${open.symbol} ${open.side.toLowerCase()} · ${money(pnl)}${open.beLocked ? ", can't lose now" : ""}.`,
    };
  }
  const clean = markets.filter((m) => m.tradeable ?? Math.abs(m.pillarScore ?? 0) >= 18);
  if (!markets.length) return { pose: "detect", text: "Reading the order books across five exchanges…" };
  if (!clean.length) return { pose: "zen", text: "No clean walls right now. Ted waits, and so should you." };
  const best = clean[0];
  const name = handle && !handle.startsWith("Ted_") ? handle.split(/[._]/)[0] : "cub";
  return {
    pose: "detect",
    text: `Hey ${name}. ${clean.length} clean wall${clean.length > 1 ? "s" : ""} today. ${best.symbol}'s ${best.side === "LONG" ? "bid" : "ask"} wall looks comfiest.`,
  };
}

export function TealHero({
  pose,
  text,
  outfit,
  winsToday,
  goal,
  onJar,
}: {
  pose: TedPose;
  text: string;
  outfit: TeddyOutfit;
  winsToday: number;
  goal: number;
  onJar: () => void;
}) {
  const pct = Math.min(1, winsToday / goal);
  return (
    <div className="relative h-[136px] rounded-[26px] border-[2.5px] border-ink overflow-hidden shadow-[4px_4px_0_rgb(var(--c-shadow))]">
      <TealScene cx={0.25} cy={0.7} rings={7} />
      <div className="absolute left-1 -bottom-2 bob">
        <HoodieTed pose={pose} size={112} outfit={outfit} />
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={text}
          initial={{ opacity: 0, y: 6, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.25 }}
          role="status"
          className="absolute left-[120px] right-3 top-3 bg-white text-[#16122B] border-2 border-[#16122B] rounded-[16px] px-3 py-2 text-[12.5px] font-extrabold leading-snug"
        >
          <span className="absolute -left-[7px] top-5 w-3 h-3 bg-white border-l-2 border-b-2 border-[#16122B] rotate-45" />
          {text}
        </motion.div>
      </AnimatePresence>
      <button
        type="button"
        onClick={onJar}
        className="absolute right-3 bottom-2.5 flex items-center gap-2 bg-[#0F3D36] border-2 border-[#97FCE4] rounded-full pl-1 pr-3 py-0.5 text-[#E9FFF9] press"
        aria-label={`Honey jar ${winsToday} of ${goal} wins today`}
      >
        <Pip size={28} />
        <span className="text-[11.5px] font-black">
          {winsToday >= goal ? "Jar full!" : `${goal - winsToday} win${goal - winsToday === 1 ? "" : "s"} to fill the jar`}
        </span>
        <span className="w-10 h-2 rounded-full bg-[#0A2B26] overflow-hidden border border-[#97FCE4]/60">
          <span className="block h-full bg-[#FFC83D]" style={{ width: `${pct * 100}%` }} />
        </span>
      </button>
    </div>
  );
}

/** Instagram-style row of real recent snaps. Wins get a honey ring; tap opens the receipt. */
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
  return (
    <div className="flex gap-3 overflow-x-auto no-scrollbar py-1 -mx-1 px-1" aria-label="Fresh snaps from traders">
      <button type="button" onClick={onOpenMine} className="shrink-0 w-[62px] flex flex-col items-center gap-1 press">
        <span className="relative w-[58px] h-[58px] rounded-full border-[2.5px] border-dashed border-ink/40 flex items-center justify-center bg-card">
          <HoodieTed pose="sit" size={40} />
          <span className="absolute -right-0.5 -bottom-0.5 w-5 h-5 rounded-full bg-lemon border-2 border-[#16122B] text-[#16122B] text-[13px] font-black leading-none flex items-center justify-center">
            {myLast ? "★" : "+"}
          </span>
        </span>
        <span className="text-[10.5px] font-black truncate w-full text-center">{myLast ? "Your win" : "Your snap"}</span>
      </button>
      {items.map((s) => (
        <button key={s.id} type="button" onClick={() => onOpen(s)} className="shrink-0 w-[62px] flex flex-col items-center gap-1 press">
          <span className="relative w-[58px] h-[58px] flex items-center justify-center">
            <span
              className="absolute inset-0 rounded-full story-ring"
              style={{ background: s.verified && s.mode === "LIVE" ? "conic-gradient(#3DDC97,#97FCE4,#FFE45C,#3DDC97)" : "conic-gradient(#FFE45C,#FFC83D,#FF9AD5,#FFE45C)" }}
            />
            <span className="absolute inset-[3px] rounded-full bg-card" />
            <span className="relative">
              <CoinBuddy symbol={s.symbol} category="crypto" mood="happy" size={46} />
            </span>
          </span>
          <span className="text-[10.5px] font-black truncate w-full text-center">{s.handle || "cub"}</span>
          <span className="text-[10px] font-black text-long-ink -mt-1">{money(s.pnlUsd)}</span>
        </button>
      ))}
      {items.length === 0 && (
        <span className="self-center text-[11.5px] font-extrabold text-muted">Wins from other cubs show up here.</span>
      )}
    </div>
  );
}

/** Full-screen micro-moment right after a snap: Ted grabs his phone. Auto-dismisses. */
export function SnapMoment({
  moment,
  onDone,
}: {
  moment: { symbol: string; side: "LONG" | "SHORT"; real: boolean } | null;
  onDone: () => void;
}) {
  useEffect(() => {
    if (!moment) return;
    const t = window.setTimeout(onDone, 1500);
    return () => window.clearTimeout(t);
  }, [moment, onDone]);
  return (
    <AnimatePresence>
      {moment && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-night/60"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onDone}
          role="status"
          aria-live="polite"
        >
          <motion.div
            initial={{ scale: 0.6, rotate: -6 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 18 }}
            className="relative w-[260px] h-[260px] rounded-full border-[3px] border-[#16122B] overflow-hidden shadow-[6px_6px_0_#FFE45C] flex flex-col items-center justify-end pb-5"
          >
            <TealScene cx={0.5} cy={0.45} rings={7} />
            <div className="relative">
              <HoodieTed pose="phone" size={128} />
            </div>
            <div className="relative font-display font-bold text-[20px] text-[#FFE45C] leading-none">Ted's on it</div>
            <div className="relative text-[12px] font-black text-[#97FCE4] mt-1">
              {moment.symbol} {moment.side.toLowerCase()} · {moment.real ? "real USDC" : "practice"}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
