// Ted's climb: the open trade as a tiny game. Bottom = stop (spikes), top = target (honey pot),
// Ted stands at the live price; ledges are the profit-ratchet steps. Toggle to the real chart any time.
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
}: {
  symbol: string;
  pxDecimals: number;
  livePx: number;
  entryPx: number;
  slPx: number;
  tpPx: number;
  side: "LONG" | "SHORT";
  beLocked?: boolean;
}) {
  const [view, setView] = useState<"climb" | "chart">("climb");
  const isLong = side === "LONG";
  const span = Math.abs(tpPx - slPx) || 1;
  // 0 at the stop, 1 at the target, whatever the side
  const prog = (p: number) => Math.max(0, Math.min(1, (isLong ? p - slPx : slPx - p) / span));
  const H = 250;
  const top = 46;
  const bottom = H - 52;
  const yOf = (p: number) => bottom - prog(p) * (bottom - top);
  const risk = Math.abs(entryPx - slPx);
  const dir = isLong ? 1 : -1;
  const ledges = [0.5, 1, 1.5]
    .map((k, i) => ({ n: i + 1, at: entryPx + dir * k * risk }))
    .filter((l) => prog(l.at) < 0.97 && prog(l.at) > prog(entryPx));
  const tedY = yOf(livePx);
  const reachedNext = ledges.find((l) => prog(livePx) < prog(l.at));
  const pct = Math.round(prog(livePx) * 100);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-black text-muted">
          {view === "climb" ? `Ted is ${pct}% of the way to the honey` : `${symbol} live chart`}
        </span>
        <div className="flex bg-ground rounded-full border-2 border-ink p-0.5" role="tablist" aria-label="Guard view">
          {(["climb", "chart"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${view === v ? "bg-lemon text-[#16122B]" : "text-muted"}`}
            >
              {v === "climb" ? "Ted view" : "Chart"}
            </button>
          ))}
        </div>
      </div>

      {view === "chart" ? (
        <CandleChart symbol={symbol} pxDecimals={pxDecimals} livePx={livePx} entryPx={entryPx} slPx={slPx} tpPx={tpPx} side={side} compact />
      ) : (
        <div className="relative rounded-[22px] border-[2.5px] border-[#16122B] overflow-hidden" style={{ height: H }}>
          <TealScene cx={0.55} cy={0.4} rings={8} rot={8} />

          {/* target: honey pot */}
          <div className="absolute right-3 top-2 flex flex-col items-center gap-0.5">
            <svg width="46" height="44" viewBox="0 0 64 62" aria-hidden="true">
              <rect x="12" y="18" width="40" height="40" rx="12" fill="#FFC83D" stroke="#16122B" strokeWidth="3" />
              <rect x="16" y="8" width="32" height="12" rx="4" fill="#C98F5A" stroke="#16122B" strokeWidth="3" />
              <path d="M20 30v12" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
            </svg>
            <span className="font-mono text-[10px] font-bold bg-[#FFE45C] text-[#16122B] border-2 border-[#16122B] rounded-md px-1">
              {fmtPx(tpPx, pxDecimals)}
            </span>
          </div>

          {/* ratchet ledges */}
          {ledges.map((l) => {
            const done = prog(livePx) >= prog(l.at);
            return (
              <div key={l.n} className="absolute left-[38%] right-[22%]" style={{ top: yOf(l.at) }}>
                <div
                  className={`h-3 rounded-full border-2 ${done ? "bg-[#3DDC97] border-[#16122B]" : "border-dashed border-[#97FCE4]"}`}
                />
                <span className={`font-mono text-[9.5px] font-bold ${done ? "text-[#C3F8E2]" : "text-[#97FCE4]"}`}>
                  {done ? "ledge locked" : `ledge ${l.n} · ${fmtPx(l.at, pxDecimals)}`}
                </span>
              </div>
            );
          })}

          {/* entry line */}
          <div className="absolute left-0 right-0 border-t-2 border-dashed border-[#97FCE4]/40" style={{ top: yOf(entryPx) }}>
            <span className="absolute left-2 top-0.5 font-mono text-[9.5px] text-[#97FCE4]">entry {fmtPx(entryPx, pxDecimals)}</span>
          </div>

          {/* Ted at the live price */}
          <motion.div
            className="absolute left-[10%]"
            animate={{ top: tedY - 92 }}
            transition={{ type: "spring", stiffness: 120, damping: 16 }}
          >
            <HoodieTed pose={pct >= 90 ? "win" : "phone"} size={78} />
          </motion.div>
          <motion.span
            className="absolute left-[34%] font-mono text-[11px] font-bold bg-white text-[#16122B] border-2 border-[#16122B] rounded-lg px-1.5"
            animate={{ top: tedY - 40 }}
            transition={{ type: "spring", stiffness: 120, damping: 16 }}
          >
            {fmtPx(livePx, pxDecimals)} now
          </motion.span>

          {/* stop: spikes */}
          <svg className="absolute left-0 bottom-0 w-full" height="40" viewBox="0 0 360 40" preserveAspectRatio="none" aria-hidden="true">
            <path
              d="M0 40V18 L12 4 L24 18 L36 4 L48 18 L60 4 L72 18 L84 4 L96 18 L108 4 L120 18 L132 4 L144 18 L156 4 L168 18 L180 4 L192 18 L204 4 L216 18 L228 4 L240 18 L252 4 L264 18 L276 4 L288 18 L300 4 L312 18 L324 4 L336 18 L348 4 L360 18 V40Z"
              fill={beLocked ? "#97FCE4" : "#FF7A7A"}
              stroke="#16122B"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <span className="absolute left-2 bottom-1 font-mono text-[10px] font-bold text-[#16122B]">
            {beLocked ? `stop at breakeven ${fmtPx(slPx, pxDecimals)} · can't lose` : `stop ${fmtPx(slPx, pxDecimals)}`}
          </span>
          {reachedNext && (
            <span className="sr-only">Next ledge at {fmtPx(reachedNext.at, pxDecimals)}</span>
          )}
        </div>
      )}
    </div>
  );
}
