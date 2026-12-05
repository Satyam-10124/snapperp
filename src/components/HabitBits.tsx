import { useEffect, useState } from "react";
import type { DbSnapRecord } from "../lib/api";
import Teddy from "./Teddy";
import HoodieTed, { Pip, TealScene } from "./HoodieTed";

export const DAILY_GOAL = 3;
export const PRACTICE_WINS_TO_UNLOCK = 3;
const TILT_LOSSES = 2;
const TILT_WINDOW_MS = 30 * 60 * 1000;
export const TILT_PAUSE_MS = 10 * 60 * 1000;

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export function winsToday(closed: DbSnapRecord[]): number {
  const t0 = startOfToday();
  return closed.filter((s) => s.pnlUsd > 0 && (s.closedAt ?? 0) >= t0).length;
}

export function practiceWins(closed: DbSnapRecord[]): number {
  return closed.filter((s) => s.mode === "PAPER" && s.pnlUsd > 0).length;
}

/** Two losses in a row within 30 min → suggest a 10-minute breather. Returns pause end time or null. */
export function tiltPauseUntil(closed: DbSnapRecord[]): number | null {
  const recent = [...closed].sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0)).slice(0, TILT_LOSSES);
  if (recent.length < TILT_LOSSES || recent.some((s) => s.pnlUsd > 0)) return null;
  const last = recent[0].closedAt ?? 0;
  if (Date.now() - last > TILT_WINDOW_MS) return null;
  const until = last + TILT_PAUSE_MS;
  return until > Date.now() ? until : null;
}

/** One line of "why" after each trade: the learning in "Duolingo for scalping". */
export function lessonFor(s: DbSnapRecord): string {
  if (s.reason === "TP_HIT") return "The wall held and price ran to your target. That's the plan working.";
  if (s.reason === "BE_RATCHET") return "Ted's ratchet moved your stop to break-even, so a reversal cost you nothing.";
  if (s.reason === "SL_HIT") return `The wall broke, so your stop did its job: you lost the $${s.riskUsd.toFixed(0)} you chose, not more.`;
  if (s.pnlUsd > 0) return "You banked it early. Locking profit is never wrong.";
  return "Closed by hand. Next time try letting the stop and target do the work.";
}

/** Daily goal ring: today's wins out of 3. The home-screen habit loop. */
export function DailyGoal({ closed, streak }: { closed: DbSnapRecord[]; streak: number }) {
  const done = Math.min(winsToday(closed), DAILY_GOAL);
  const pct = done / DAILY_GOAL;
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-2.5 bg-card rounded-[18px] sticker-sm px-3 py-2">
      <svg width="38" height="38" viewBox="0 0 38 38" role="img" aria-label={`${done} of ${DAILY_GOAL} daily wins`}>
        <circle cx="19" cy="19" r={r} fill="none" stroke="rgb(var(--c-lilac))" strokeWidth="6" />
        <circle
          cx="19" cy="19" r={r} fill="none" stroke="#3DDC97" strokeWidth="6" strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 19 19)"
        />
        <text x="19" y="23" textAnchor="middle" fontSize="11" fontWeight="800" fill="rgb(var(--c-ink))">{done}/{DAILY_GOAL}</text>
      </svg>
      <div className="min-w-0">
        <div className="font-display font-bold text-[14px] leading-tight">
          {done >= DAILY_GOAL ? "Daily goal done! 🍯" : `Win ${DAILY_GOAL - done} more today`}
        </div>
        <div className="text-[11px] font-extrabold text-muted">
          {streak > 0 ? `${streak}-win streak · keep it alive` : "Practice wins count too"}
        </div>
      </div>
    </div>
  );
}

/** Kind, honest pause after two quick losses. The user can still override. */
export function TiltPause({ until, onBreak, onOverride }: { until: number; onBreak: () => void; onOverride: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const total = TILT_PAUSE_MS;
  const left = Math.max(0, until - now);
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000).toString().padStart(2, "0");
  const r = 120;
  const c = 2 * Math.PI * r;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden" role="dialog" aria-modal="true" aria-label="Take a breather">
      <TealScene cx={0.5} cy={0.3} rings={9} />
      <div className="relative w-full max-w-[400px] px-6 flex flex-col items-center gap-3 text-center text-[#F2FFFB]">
        <div className="relative w-[268px] h-[268px]">
          <svg className="absolute inset-0" width="268" height="268" viewBox="0 0 268 268" aria-hidden="true">
            <circle cx="134" cy="134" r={r} fill="none" stroke="rgba(151,252,228,0.2)" strokeWidth="12" />
            <circle
              cx="134"
              cy="134"
              r={r}
              fill="none"
              stroke="#97FCE4"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${(c * left) / total} ${c}`}
              transform="rotate(-90 134 134)"
            />
          </svg>
          <div className="absolute inset-x-0 top-9 flex justify-center bob">
            <HoodieTed pose="zen" size={176} label="Ted meditating" />
          </div>
        </div>
        <div className="font-mono font-bold text-[32px] text-[#FFE45C]">
          {mm}:{ss}
        </div>
        <h2 className="m-0 font-display font-bold text-[26px] leading-tight">Two stops in a row. Ted's taking a breather.</h2>
        <p className="m-0 text-[14px] font-bold text-[#BFEFE3] leading-relaxed">
          Your stops did their job: each loss was the size you picked. Pausing now is how you avoid the revenge trade.
        </p>
        <div className="w-full flex flex-col gap-2 pt-2">
          <button onClick={onBreak} className="h-14 rounded-[20px] bg-[#97FCE4] text-[#16122B] border-[2.5px] border-[#16122B] shadow-[4px_4px_0_#FFE45C] press font-display font-bold text-[17px]">
            Breathe with Ted
          </button>
          <button onClick={onOverride} className="h-11 rounded-[16px] text-[#97FCE4] font-extrabold text-sm">
            Snap anyway (not recommended)
          </button>
        </div>
        <div className="flex items-center gap-2 text-[12px] font-bold text-[#BFEFE3]">
          <Pip size={30} /> Pip is holding your streak while you rest.
        </div>
      </div>
    </div>
  );
}
