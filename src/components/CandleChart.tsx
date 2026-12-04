import { useEffect, useMemo, useState } from "react";
import { fetchCandles, type CandleBar } from "../lib/api";
import { fmtPx } from "./Bits";

export type CandleInterval = "1m" | "5m" | "15m" | "1h";

const INTERVALS: CandleInterval[] = ["1m", "5m", "15m", "1h"];

function fmtTime(ts: number, interval: CandleInterval): string {
  const d = new Date(ts);
  if (interval === "1h") {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function CandleChart({
  symbol,
  pxDecimals = 2,
  livePx,
  entryPx,
  slPx,
  tpPx,
  side,
  compact = false,
  className = "",
}: {
  symbol: string;
  pxDecimals?: number;
  livePx?: number;
  entryPx?: number;
  slPx?: number;
  tpPx?: number;
  side?: "LONG" | "SHORT";
  compact?: boolean;
  className?: string;
}) {
  const [interval, setIntervalTf] = useState<CandleInterval>("5m");
  const [candles, setCandles] = useState<CandleBar[]>([]);
  const [loading, setLoading] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const load = async () => {
      const bars = await fetchCandles(symbol, interval);
      if (alive) {
        setCandles(bars);
        setLoading(false);
      }
    };
    load();
    const id = window.setInterval(load, 10_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [symbol, interval]);

  // Update the latest candle close with live mid price for silky ticking
  const bars = useMemo(() => {
    if (!candles.length) return [];
    const slice = compact ? candles.slice(-34) : candles.slice(-56);
    if (!livePx || livePx <= 0) return slice;
    const copy = [...slice];
    const last = { ...copy[copy.length - 1] };
    last.c = livePx;
    last.h = Math.max(last.h, livePx);
    last.l = Math.min(last.l, livePx);
    copy[copy.length - 1] = last;
    return copy;
  }, [candles, livePx, compact]);

  const width = compact ? 360 : 660;
  const height = compact ? 156 : 250;
  const padL = 8;
  const padR = compact ? 58 : 74;
  const padT = 12;
  const padB = compact ? 18 : 26;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const volH = compact ? 18 : 28;

  const { minP, maxP, maxV } = useMemo(() => {
    if (!bars.length) return { minP: 0, maxP: 1, maxV: 1 };
    let lo = Infinity;
    let hi = -Infinity;
    let mv = 0;
    for (const b of bars) {
      if (b.l < lo) lo = b.l;
      if (b.h > hi) hi = b.h;
      if (b.v > mv) mv = b.v;
    }
    // Include entry/SL/TP gently if within 3% of candle range so lines stay visible without squashing candles
    const mid = (lo + hi) / 2 || 1;
    for (const lvl of [entryPx, slPx, tpPx]) {
      if (lvl && Math.abs(lvl - mid) / mid < 0.035) {
        if (lvl < lo) lo = lvl;
        if (lvl > hi) hi = lvl;
      }
    }
    const pad = Math.max((hi - lo) * 0.1, mid * 0.0012);
    return { minP: lo - pad, maxP: hi + pad, maxV: mv || 1 };
  }, [bars, entryPx, slPx, tpPx]);

  const yOf = (p: number) => {
    const ratio = (p - minP) / Math.max(1e-9, maxP - minP);
    return padT + chartH - ratio * chartH;
  };

  const activeBar =
    hoverIdx != null && bars[hoverIdx] ? bars[hoverIdx] : bars.length ? bars[bars.length - 1] : null;
  const lastPx = livePx || activeBar?.c || 0;
  const firstOpen = bars[0]?.o || lastPx || 1;
  const spanPct = ((lastPx - firstOpen) / firstOpen) * 100;

  return (
    <div
      className={`bg-white rounded-[22px] border-2 border-ink overflow-hidden ${
        compact ? "p-2.5" : "p-3.5 sticker"
      } ${className}`}
    >
      {/* Top Bar: Coin + OHLC + Timeframes */}
      <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display font-bold text-sm leading-none">
            {symbol}-PERP
          </span>
          <span className="font-mono text-xs font-bold text-ink">
            {fmtPx(lastPx, pxDecimals)}
          </span>
          <span
            className={`text-[11px] font-extrabold px-1.5 py-0.5 rounded-full border border-ink/20 ${
              spanPct >= 0 ? "bg-long-tint text-long-ink" : "bg-short-tint text-short-ink"
            }`}
          >
            {spanPct >= 0 ? "+" : ""}
            {spanPct.toFixed(2)}%
          </span>
          {side && !compact && (
            <span
              className={`text-[10.5px] font-extrabold px-2 py-0.5 rounded-full border border-ink ${
                side === "LONG" ? "bg-long-tint text-long-ink" : "bg-short-tint text-short-ink"
              }`}
            >
              Ted: {side}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 bg-ground p-0.5 rounded-full border border-ink/30">
          {INTERVALS.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIntervalTf(tf);
              }}
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold transition-colors ${
                tf === interval ? "bg-lemon text-ink border border-ink" : "text-muted hover:text-ink"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive OHLC Readout (full mode or while hovering) */}
      {activeBar && (!compact || hoverIdx != null) && (
        <div className="flex items-center gap-2.5 text-[10.5px] font-mono text-muted mb-1 overflow-x-auto no-scrollbar">
          <span>{fmtTime(activeBar.t, interval)}</span>
          <span>O {fmtPx(activeBar.o, pxDecimals)}</span>
          <span className="text-long-ink">H {fmtPx(activeBar.h, pxDecimals)}</span>
          <span className="text-short-ink">L {fmtPx(activeBar.l, pxDecimals)}</span>
          <span className="text-ink font-bold">C {fmtPx(activeBar.c, pxDecimals)}</span>
        </div>
      )}

      {/* SVG Candle Canvas */}
      <div
        className="relative w-full bg-ground/70 rounded-[14px] border border-ink/15 overflow-hidden select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {loading && bars.length === 0 ? (
          <div
            className="flex items-center justify-center text-xs font-extrabold text-muted"
            style={{ height: compact ? 140 : 220 }}
          >
            Loading {symbol} candles…
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block"
            onMouseMove={(e) => {
              if (!bars.length) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * width - padL;
              const idx = Math.max(0, Math.min(bars.length - 1, Math.floor((relX / chartW) * bars.length)));
              setHoverIdx(idx);
            }}
          >
            {/* Subtle horizontal grid */}
            {[0.2, 0.5, 0.8].map((f) => {
              const p = minP + (maxP - minP) * (1 - f);
              const y = padT + chartH * f;
              return (
                <g key={f}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={padL + chartW}
                    y2={y}
                    stroke="#16122B"
                    strokeOpacity="0.09"
                    strokeDasharray="3 4"
                  />
                  <text
                    x={padL + chartW + 5}
                    y={y + 3.5}
                    fill="#56507A"
                    fontSize={compact ? "8.5" : "10"}
                    fontFamily="Space Mono, monospace"
                    fontWeight="700"
                  >
                    {p >= 1000 ? p.toFixed(0) : p.toFixed(Math.min(pxDecimals, 3))}
                  </text>
                </g>
              );
            })}

            {/* TP / SL / Entry Overlay Lines */}
            {tpPx && tpPx >= minP && tpPx <= maxP && (
              <g>
                <line
                  x1={padL}
                  y1={yOf(tpPx)}
                  x2={padL + chartW}
                  y2={yOf(tpPx)}
                  stroke="#146B4C"
                  strokeWidth="1.6"
                  strokeDasharray="5 4"
                />
                <rect
                  x={padL + chartW + 2}
                  y={yOf(tpPx) - 8}
                  width={padR - 4}
                  height="16"
                  rx="6"
                  fill="#C3F8E2"
                  stroke="#16122B"
                  strokeWidth="1.2"
                />
                <text
                  x={padL + chartW + 6}
                  y={yOf(tpPx) + 3}
                  fill="#146B4C"
                  fontSize={compact ? "8" : "9"}
                  fontFamily="Space Mono, monospace"
                  fontWeight="700"
                >
                  TP
                </text>
              </g>
            )}

            {slPx && slPx >= minP && slPx <= maxP && (
              <g>
                <line
                  x1={padL}
                  y1={yOf(slPx)}
                  x2={padL + chartW}
                  y2={yOf(slPx)}
                  stroke="#9E3A2E"
                  strokeWidth="1.6"
                  strokeDasharray="5 4"
                />
                <rect
                  x={padL + chartW + 2}
                  y={yOf(slPx) - 8}
                  width={padR - 4}
                  height="16"
                  rx="6"
                  fill="#FFD6D6"
                  stroke="#16122B"
                  strokeWidth="1.2"
                />
                <text
                  x={padL + chartW + 6}
                  y={yOf(slPx) + 3}
                  fill="#9E3A2E"
                  fontSize={compact ? "8" : "9"}
                  fontFamily="Space Mono, monospace"
                  fontWeight="700"
                >
                  SL
                </text>
              </g>
            )}

            {/* Volume Mini-Bars + Neo-Cute Candles */}
            {bars.map((b, i) => {
              const step = chartW / Math.max(1, bars.length);
              const cx = padL + i * step + step / 2;
              const bodyW = Math.max(2.5, Math.min(compact ? 7 : 9, step * 0.66));
              const bull = b.c >= b.o;
              const yH = yOf(b.h);
              const yL = yOf(b.l);
              const yO = yOf(b.o);
              const yC = yOf(b.c);
              const bodyY = Math.min(yO, yC);
              const bodyH = Math.max(1.8, Math.abs(yC - yO));
              const vBarH = (b.v / maxV) * volH;
              const hovered = hoverIdx === i;

              return (
                <g key={b.t}>
                  {/* Subtle volume bar */}
                  <rect
                    x={cx - bodyW / 2}
                    y={padT + chartH - vBarH}
                    width={bodyW}
                    height={vBarH}
                    rx="1.5"
                    fill={bull ? "#3DDC97" : "#FF7A7A"}
                    opacity={hovered ? 0.42 : 0.2}
                  />
                  {/* Wick */}
                  <line
                    x1={cx}
                    y1={yH}
                    x2={cx}
                    y2={yL}
                    stroke="#16122B"
                    strokeWidth={hovered ? "1.8" : "1.2"}
                    strokeLinecap="round"
                  />
                  {/* Candle Body */}
                  <rect
                    x={cx - bodyW / 2}
                    y={bodyY}
                    width={bodyW}
                    height={bodyH}
                    rx="2"
                    fill={bull ? "#3DDC97" : "#FF7A7A"}
                    stroke="#16122B"
                    strokeWidth={hovered ? "1.6" : "1.1"}
                  />
                </g>
              );
            })}

            {/* Live Price Tag Line */}
            {lastPx >= minP && lastPx <= maxP && (
              <g>
                <line
                  x1={padL}
                  y1={yOf(lastPx)}
                  x2={padL + chartW}
                  y2={yOf(lastPx)}
                  stroke="#16122B"
                  strokeWidth="1.2"
                  strokeDasharray="2 3"
                  opacity="0.7"
                />
                <rect
                  x={padL + chartW + 2}
                  y={yOf(lastPx) - 9}
                  width={padR - 4}
                  height="18"
                  rx="6"
                  fill="#FFE45C"
                  stroke="#16122B"
                  strokeWidth="1.4"
                />
                <text
                  x={padL + chartW + 6}
                  y={yOf(lastPx) + 3.5}
                  fill="#16122B"
                  fontSize={compact ? "8" : "9.5"}
                  fontFamily="Space Mono, monospace"
                  fontWeight="700"
                >
                  {lastPx >= 1000 ? lastPx.toFixed(0) : lastPx.toFixed(Math.min(pxDecimals, 2))}
                </text>
              </g>
            )}

            {/* Hover vertical guide */}
            {hoverIdx != null && bars[hoverIdx] && (
              <line
                x1={padL + hoverIdx * (chartW / bars.length) + chartW / bars.length / 2}
                y1={padT}
                x2={padL + hoverIdx * (chartW / bars.length) + chartW / bars.length / 2}
                y2={padT + chartH}
                stroke="#16122B"
                strokeWidth="1"
                strokeDasharray="3 3"
                opacity="0.45"
              />
            )}

            {/* X-axis timestamps */}
            {[0, Math.floor(bars.length / 2), bars.length - 1].map((idx) => {
              const b = bars[idx];
              if (!b) return null;
              const x = padL + idx * (chartW / Math.max(1, bars.length)) + 6;
              return (
                <text
                  key={idx}
                  x={Math.min(padL + chartW - 28, x)}
                  y={height - 4}
                  fill="#56507A"
                  fontSize={compact ? "8" : "9.5"}
                  fontFamily="Space Mono, monospace"
                  fontWeight="700"
                >
                  {fmtTime(b.t, interval)}
                </text>
              );
            })}
          </svg>
        )}
      </div>

      {/* Compact legend row for SL / TP prices */}
      {(slPx || tpPx) && (
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-extrabold mt-1.5 px-0.5">
          {slPx && <span className="text-short-ink">Stop {fmtPx(slPx, pxDecimals)}</span>}
          {entryPx && <span className="text-muted">Entry {fmtPx(entryPx, pxDecimals)}</span>}
          {tpPx && <span className="text-long-ink">Target {fmtPx(tpPx, pxDecimals)}</span>}
        </div>
      )}
    </div>
  );
}
