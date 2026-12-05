import { useEffect, useState } from "react";
import type { DbSnapRecord } from "../lib/api";
import Teddy from "./Teddy";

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
  const left = Math.max(0, until - now);
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000).toString().padStart(2, "0");
  return (
    <div className="fixed inset-0 z-50 bg-night/70 flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Take a breather">
      <div className="w-full max-w-[380px] bg-ground rounded-[28px] sticker p-5 flex flex-col items-center gap-3 text-center">
        <Teddy size={88} mood="sad" />
        <h2 className="m-0 font-display font-bold text-[22px]">Two in a row. Ted says breathe.</h2>
        <p className="m-0 text-[14px] font-semibold text-muted">
          Your stops did their job: each loss was the size you picked. Traders who pause after two losses make fewer revenge trades.
        </p>
        <div className="font-display font-bold text-[34px]">{mm}:{ss}</div>
        <div className="w-full flex flex-col gap-2">
          <button onClick={onBreak} className="h-12 rounded-[16px] bg-lemon sticker press font-display font-bold">Take the break</button>
          <button onClick={onOverride} className="h-11 rounded-[16px] bg-card sticker-sm press font-extrabold text-sm text-muted">Snap anyway</button>
        </div>
      </div>
    </div>
  );
}
