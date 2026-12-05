// Ted's Climb: clean collision-free visual climb from Stop floor up to Target honey pot,
// with 1-tap toggle to the full live candlestick chart.
import { useState } from "react";
import { motion } from "motion/react";
import HoodieTed, { TealScene } from "./HoodieTed";
import CandleChart from "./CandleChart";
import { fmtPx } from "./Bits";

export default function GuardScene({
  symbol,
  pxDecimals,
  livePx,
  entryPx,
  slPx,
  tpPx,
  side,
  beLocked = false,
  wsLive = false,
}: {
  symbol: string;
  pxDecimals: number;
  livePx: number;
  entryPx: number;
  slPx: number;
  tpPx: number;
  side: "LONG" | "SHORT";
  beLocked?: boolean;
  wsLive?: boolean;
}) {
  const [view, setView] = useState<"climb" | "chart">("climb");
  const isLong = side === "LONG";
  const span = Math.abs(tpPx - slPx) || 1;
  const prog = (p: number) => Math.max(0, Math.min(1, (isLong ? p - slPx : slPx - p) / span));

  const H = 264;
  const top = 46;
  const bottom = H - 52;
  const yOf = (p: number) => bottom - prog(p) * (bottom - top);

  const risk = Math.max(entryPx * 0.002, Math.abs(entryPx - slPx));
  const dir = isLong ? 1 : -1;
  const entryY = yOf(entryPx);

  // Only 2 crisp milestone ledges (BE+ at ~1.0R and Trail at ~1.6R) with enforced >= 38px vertical clearance!
  const rawLedges = [
    { n: 1, tag: "BE+ Ledge", at: entryPx + dir * 0.95 * risk },
    { n: 2, tag: "Trail Ledge", at: entryPx + dir * 1.6 * risk },
  ].filter((l) => prog(l.at) > prog(entryPx) + 0.08 && prog(l.at) < 0.9);

  const ledges: Array<{ n: number; tag: string; at: number; y: number }> = [];
  for (const l of rawLedges) {
    const y = yOf(l.at);
    const tooCloseToEntry = Math.abs(y - entryY) < 28;
    const tooCloseToPrev = ledges.some((prev) => Math.abs(prev.y - y) < 38);
    if (!tooCloseToEntry && !tooCloseToPrev) {
      ledges.push({ ...l, y });
    }
  }

  const tedY = yOf(livePx);
  const clampedTedTop = Math.max(14, Math.min(H - 116, tedY - 68));
  const pct = Math.round(prog(livePx) * 100);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-black text-muted">
          {view === "climb" ? `Progress to target: ${pct}%` : `${symbol} live chart`}
        </span>
        <div className="flex bg-ground rounded-full border-2 border-ink p-0.5" role="tablist" aria-label="Position view">
          {(["climb", "chart"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                view === v ? "bg-lemon text-[#16122B]" : "text-muted"
              }`}
            >
              {v === "climb" ? "Ted Climb" : "Chart"}
            </button>
          ))}
        </div>
      </div>

      {view === "chart" ? (
        <CandleChart
          symbol={symbol}
          pxDecimals={pxDecimals}
          livePx={livePx}
          entryPx={entryPx}
          slPx={slPx}
          tpPx={tpPx}
          side={side}
          wsLive={wsLive}
          compact
        />
      ) : (
        <div className="relative rounded-[22px] border-[2.5px] border-[#16122B] overflow-hidden" style={{ height: H }}>
          <TealScene cx={0.55} cy={0.4} rings={8} rot={8} />

          {/* Target honey pot (top-right corner, clear of ledges) */}
          <div className="absolute right-3 top-2.5 flex flex-col items-center gap-0.5 z-10">
            <svg width="38" height="36" viewBox="0 0 64 62" aria-hidden="true">
              <rect x="12" y="18" width="40" height="40" rx="12" fill="#FFC83D" stroke="#16122B" strokeWidth="3" />
              <rect x="16" y="8" width="32" height="12" rx="4" fill="#C98F5A" stroke="#16122B" strokeWidth="3" />
              <path d="M20 30v12" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
            </svg>
            <span className="font-mono text-[10px] font-bold bg-[#FFE45C] text-[#16122B] border-2 border-[#16122B] rounded-md px-1.5">
              TP {fmtPx(tpPx, pxDecimals)}
            </span>
          </div>

          {/* Right-lane profit ratchet ledges (cleanly separated from left-lane Ted & live price!) */}
          {ledges.map((l) => {
            const done = prog(livePx) >= prog(l.at);
            return (
              <div
                key={l.n}
                className="absolute left-[43%] right-[24%] flex flex-col gap-0.5"
                style={{ top: l.y }}
              >
                <div
                  className={`h-2 rounded-full border-[1.5px] ${
                    done ? "bg-[#3DDC97] border-[#16122B]" : "border-dashed border-[#97FCE4]/85"
                  }`}
                />
                <span
                  className={`font-mono text-[9.5px] font-bold leading-none whitespace-nowrap ${
                    done ? "text-[#C3F8E2]" : "text-[#97FCE4]"
                  }`}
                >
                  {done ? `${l.tag} locked` : `${l.tag} · ${fmtPx(l.at, pxDecimals)}`}
                </span>
              </div>
            );
          })}

          {/* Entry reference line */}
          <div
            className="absolute left-0 right-0 border-t border-dashed border-[#97FCE4]/45 pointer-events-none"
            style={{ top: entryY }}
          >
            <span className="absolute right-2.5 -top-4 font-mono text-[9.5px] font-bold text-[#97FCE4]/90 bg-[#0B2F2A]/85 px-1.5 py-0.5 rounded">
              Entry {fmtPx(entryPx, pxDecimals)}
            </span>
          </div>

          {/* Left-lane Hoodie Ted + attached live price pill (zero collision with right-lane ledges!) */}
          <motion.div
            className="absolute left-3 flex flex-col items-center z-10"
            animate={{ top: clampedTedTop }}
            transition={{ type: "spring", stiffness: 140, damping: 18 }}
          >
            <HoodieTed pose={pct >= 88 ? "win" : "phone"} size={66} />
            <span className="-mt-1 font-mono text-[10.5px] font-bold bg-white text-[#16122B] border-2 border-[#16122B] rounded-lg px-2 py-0.5 shadow-[2px_2px_0_#16122B]">
              {fmtPx(livePx, pxDecimals)}
            </span>
          </motion.div>

          {/* Stop floor */}
          <svg
            className="absolute left-0 bottom-0 w-full"
            height="36"
            viewBox="0 0 360 40"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 40V18 L12 4 L24 18 L36 4 L48 18 L60 4 L72 18 L84 4 L96 18 L108 4 L120 18 L132 4 L144 18 L156 4 L168 18 L180 4 L192 18 L204 4 L216 18 L228 4 L240 18 L252 4 L264 18 L276 4 L288 18 L300 4 L312 18 L324 4 L336 18 L348 4 L360 18 V40Z"
              fill={beLocked ? "#97FCE4" : "#FF7A7A"}
              stroke="#16122B"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <span className="absolute left-2.5 bottom-1 font-mono text-[10px] font-bold text-[#16122B]">
            {beLocked
              ? `Breakeven stop ${fmtPx(slPx, pxDecimals)} · risk-free`
              : `Stop ${fmtPx(slPx, pxDecimals)}`}
          </span>
        </div>
      )}
    </div>
  );
}
