import { useEffect, useRef, useState } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  ColorType,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type IPriceLine,
  type UTCTimestamp,
} from "lightweight-charts";
import { fetchCandles, type CandleBar } from "../lib/api";
import { fmtPx } from "./Bits";

export type CandleInterval = "1m" | "5m" | "15m" | "1h";

const INTERVALS: CandleInterval[] = ["1m", "5m", "15m", "1h"];

const TV_SYMBOL_MAP: Record<string, string> = {
  BTC: "BINANCE:BTCUSDT.P",
  ETH: "BINANCE:ETHUSDT.P",
  SOL: "BINANCE:SOLUSDT.P",
  HYPE: "KUCOIN:HYPEUSDT",
  ZEC: "BINANCE:ZECUSDT.P",
  XRP: "BINANCE:XRPUSDT.P",
  SUI: "BINANCE:SUIUSDT.P",
  AAVE: "BINANCE:AAVEUSDT.P",
  AVAX: "BINANCE:AVAXUSDT.P",
  DOGE: "BINANCE:DOGEUSDT.P",
  XAU: "OANDA:XAUUSD",
  XAG: "OANDA:XAGUSD",
  NVDA: "NASDAQ:NVDA",
  TSLA: "NASDAQ:TSLA",
  PLTR: "NASDAQ:PLTR",
  COIN: "NASDAQ:COIN",
  MSTR: "NASDAQ:MSTR",
  AAPL: "NASDAQ:AAPL",
};

const TV_INTERVAL_MAP: Record<CandleInterval, string> = {
  "1m": "1",
  "5m": "5",
  "15m": "15",
  "1h": "60",
};

function chartTheme() {
  const dark = document.documentElement.classList.contains("dark");
  return dark
    ? { bg: "#1F1A3A", text: "#B0A8D8", grid: "rgba(241,236,255,0.06)", ink: "#F1ECFF", border: "rgba(241,236,255,0.16)", candleEdge: "#0A0816" }
    : { bg: "#FAF8FF", text: "#56507A", grid: "rgba(22,18,43,0.065)", ink: "#16122B", border: "rgba(22,18,43,0.16)", candleEdge: "#16122B" };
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
  const [engine, setEngine] = useState<"hl" | "tv">("hl");
  const [loading, setLoading] = useState(true);
  const [ohlc, setOhlc] = useState<{ o: number; h: number; l: number; c: number; pct: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const lastBarRef = useRef<CandleBar | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);

  const chartHeight = compact ? 185 : 310;

  // Mount official TradingView Lightweight Charts v5 instance
  useEffect(() => {
    if (engine !== "hl") return;
    const el = containerRef.current;
    if (!el) return;

    const initialWidth = Math.max(
      260,
      Math.floor(el.getBoundingClientRect().width || el.clientWidth || window.innerWidth - 48)
    );

    const th = chartTheme();
    const chart = createChart(el, {
      width: initialWidth,
      height: chartHeight,
      layout: {
        background: { type: ColorType.Solid, color: th.bg },
        textColor: th.text,
        fontFamily: "'Space Mono', monospace",
        fontSize: compact ? 10 : 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: th.grid },
        horzLines: { color: th.grid },
      },
      crosshair: {
        vertLine: { color: th.ink, width: 1, style: LineStyle.Dashed, labelBackgroundColor: "#16122B" },
        horzLine: { color: th.ink, width: 1, style: LineStyle.Dashed, labelBackgroundColor: "#FFE45C" },
      },
      rightPriceScale: {
        borderColor: th.border,
        scaleMargins: { top: 0.12, bottom: 0.18 },
      },
      timeScale: {
        borderColor: th.border,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#3DDC97",
      downColor: "#FF7A7A",
      borderUpColor: th.candleEdge,
      borderDownColor: th.candleEdge,
      wickUpColor: th.candleEdge,
      wickDownColor: th.candleEdge,
      borderVisible: true,
      priceFormat: {
        type: "price",
        precision: pxDecimals,
        minMove: 1 / 10 ** Math.max(0, pxDecimals),
      },
    });

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "",
    });
    volSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 },
    });

    // Re-skin live when the user flips day/night.
    const themeObs = new MutationObserver(() => {
      const t = chartTheme();
      chart.applyOptions({
        layout: { background: { type: ColorType.Solid, color: t.bg }, textColor: t.text },
        grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
        crosshair: { vertLine: { color: t.ink }, horzLine: { color: t.ink } },
        rightPriceScale: { borderColor: t.border },
        timeScale: { borderColor: t.border },
      });
      candleSeries.applyOptions({ borderUpColor: t.candleEdge, borderDownColor: t.candleEdge, wickUpColor: t.candleEdge, wickDownColor: t.candleEdge });
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        const last = lastBarRef.current;
        if (last) {
          setOhlc({
            o: last.o,
            h: last.h,
            l: last.l,
            c: last.c,
            pct: last.o > 0 ? ((last.c - last.o) / last.o) * 100 : 0,
          });
        }
        return;
      }
      const d = param.seriesData.get(candleSeries) as
        | { open: number; high: number; low: number; close: number }
        | undefined;
      if (d && typeof d.open === "number") {
        setOhlc({
          o: d.open,
          h: d.high,
          l: d.low,
          c: d.close,
          pct: d.open > 0 ? ((d.close - d.open) / d.open) * 100 : 0,
        });
      }
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volSeriesRef.current = volSeries;
    priceLinesRef.current = [];

    const ro = new ResizeObserver(() => {
      if (el && chartRef.current) {
        const w = Math.floor(el.getBoundingClientRect().width || el.clientWidth);
        if (w > 120) chartRef.current.applyOptions({ width: w });
      }
    });
    ro.observe(el);
    const rafId = window.requestAnimationFrame(() => {
      if (el && chartRef.current) {
        const w = Math.floor(el.getBoundingClientRect().width || el.clientWidth);
        if (w > 120) chartRef.current.applyOptions({ width: w });
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      themeObs.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volSeriesRef.current = null;
      priceLinesRef.current = [];
    };
  }, [engine, chartHeight, compact, pxDecimals]);

  // Load real Hyperliquid L1 candles & keep synced every 10s
  useEffect(() => {
    if (engine !== "hl") return;
    let alive = true;
    let firstLoad = true;
    setLoading(true);

    const applyBars = (raw: CandleBar[]) => {
      if (!alive || !candleSeriesRef.current || !volSeriesRef.current || !raw.length) return;
      const bySec = new Map<number, CandleBar>();
      for (const b of raw) {
        const sec = Math.floor(b.t / 1000);
        if (sec > 0 && Number.isFinite(b.c)) bySec.set(sec, b);
      }
      const sortedSecs = Array.from(bySec.keys()).sort((a, b) => a - b);
      const cData = sortedSecs.map((sec) => {
        const b = bySec.get(sec)!;
        return { time: sec as UTCTimestamp, open: b.o, high: b.h, low: b.l, close: b.c };
      });
      const vData = sortedSecs.map((sec) => {
        const b = bySec.get(sec)!;
        return {
          time: sec as UTCTimestamp,
          value: b.v,
          color: b.c >= b.o ? "rgba(61, 220, 151, 0.35)" : "rgba(255, 122, 122, 0.35)",
        };
      });

      candleSeriesRef.current.setData(cData);
      volSeriesRef.current.setData(vData);

      const latest = bySec.get(sortedSecs[sortedSecs.length - 1])!;
      lastBarRef.current = latest;
      setOhlc({
        o: latest.o,
        h: latest.h,
        l: latest.l,
        c: latest.c,
        pct: latest.o > 0 ? ((latest.c - latest.o) / latest.o) * 100 : 0,
      });

      if (firstLoad && chartRef.current) {
        const visibleCount = compact ? 38 : 70;
        const from = Math.max(0, cData.length - visibleCount);
        chartRef.current.timeScale().setVisibleLogicalRange({ from, to: cData.length + 3 });
        firstLoad = false;
      }
      setLoading(false);
    };

    // Instant warm cache paint (<10ms on mobile!) before background refresh
    const cacheKey = `sp_candles_${symbol}_${interval}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) applyBars(JSON.parse(cached) as CandleBar[]);
    } catch {
      // ignore
    }

    const load = async () => {
      const raw = await fetchCandles(symbol, interval);
      if (!alive) return;
      if (!raw.length) {
        setLoading(false);
        return;
      }
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(raw.slice(-80)));
      } catch {
        // ignore quota
      }
      applyBars(raw);
    };

    load();
    const id = window.setInterval(load, 10_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [symbol, interval, engine, compact]);

  // Real-time 2-second live price tick directly on the active TradingView candle!
  useEffect(() => {
    if (engine !== "hl" || !livePx || livePx <= 0) return;
    const series = candleSeriesRef.current;
    const last = lastBarRef.current;
    if (!series || !last) return;
    const updated: CandleBar = {
      ...last,
      c: livePx,
      h: Math.max(last.h, livePx),
      l: Math.min(last.l, livePx),
    };
    lastBarRef.current = updated;
    try {
      series.update({
        time: Math.floor(updated.t / 1000) as UTCTimestamp,
        open: updated.o,
        high: updated.h,
        low: updated.l,
        close: updated.c,
      });
    } catch {
      // ignore out-of-order tick during symbol transition
    }
  }, [livePx, engine]);

  // Sync TradingView Price Lines (TP / SL / Entry) cleanly
  useEffect(() => {
    if (engine !== "hl") return;
    const series = candleSeriesRef.current;
    if (!series) return;

    for (const pl of priceLinesRef.current) {
      try {
        series.removePriceLine(pl);
      } catch {
        // ignore
      }
    }
    priceLinesRef.current = [];

    if (tpPx && tpPx > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: tpPx,
          color: "#146B4C",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "TP",
        })
      );
    }
    if (slPx && slPx > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: slPx,
          color: "#9E3A2E",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "SL",
        })
      );
    }
    if (entryPx && entryPx > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: entryPx,
          color: "#56507A",
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: false,
          title: "ENTRY",
        })
      );
    }
  }, [tpPx, slPx, entryPx, engine, symbol]);

  const tvSym = TV_SYMBOL_MAP[symbol] || "BINANCE:BTCUSDT.P";
  const tvEmbedUrl = `https://s.tradingview.com/widgetembed/?symbol=${encodeURIComponent(
    tvSym
  )}&interval=${TV_INTERVAL_MAP[interval]}&theme=light&style=1&timezone=Etc%2FUTC&hide_side_toolbar=1&allow_symbol_change=0&save_image=0`;

  const displayPx = livePx || ohlc?.c || 0;

  return (
    <div
      className={`bg-card rounded-[22px] border-2 border-ink overflow-hidden ${
        compact ? "p-2.5" : "p-3.5 sticker"
      } ${className}`}
    >
      {/* Chart Header: Coin + Live Price + Timeframes + HL/TV Pro Toggle */}
      <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-display font-bold text-sm leading-none">{symbol}-PERP</span>
          <span className="font-mono text-xs font-bold text-ink">{fmtPx(displayPx, pxDecimals)}</span>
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

        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 bg-ground p-0.5 rounded-full border border-ink/30">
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

          {!compact && (
            <button
              type="button"
              onClick={() => setEngine((e) => (e === "hl" ? "tv" : "hl"))}
              title="Switch between Hyperliquid-exact TradingView Lightweight Chart and TradingView Pro Embed"
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-black border border-ink press ${
                engine === "tv" ? "bg-aqua text-ink" : "bg-card text-muted"
              }`}
            >
              {engine === "hl" ? "TV Exact" : "TV Pro"}
            </button>
          )}
        </div>
      </div>

      {/* Live OHLCV Crosshair Readout */}
      {engine === "hl" && ohlc && !compact && (
        <div className="flex items-center gap-3 text-[10.5px] font-mono text-muted mb-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-sans font-extrabold px-1.5 py-0.5 rounded bg-ground text-ink">
            TradingView · Hyperliquid L1 Feed
          </span>
          <span>O {fmtPx(ohlc.o, pxDecimals)}</span>
          <span className="text-long-ink">H {fmtPx(ohlc.h, pxDecimals)}</span>
          <span className="text-short-ink">L {fmtPx(ohlc.l, pxDecimals)}</span>
          <span className="text-ink font-bold">C {fmtPx(ohlc.c, pxDecimals)}</span>
        </div>
      )}

      {/* Chart Body */}
      <div className="relative w-full rounded-[14px] border border-ink/15 overflow-hidden bg-card">
        {engine === "hl" ? (
          <>
            <div ref={containerRef} style={{ width: "100%", height: chartHeight }} />
            {loading && (
              <div className="absolute inset-0 bg-card/80 flex items-center justify-center text-xs font-extrabold text-muted pointer-events-none">
                Loading live Hyperliquid candles…
              </div>
            )}
          </>
        ) : (
          <iframe
            title={`TradingView ${symbol}`}
            src={tvEmbedUrl}
            style={{ width: "100%", height: chartHeight, border: 0 }}
            loading="lazy"
          />
        )}
      </div>

      {/* SL / Entry / TP Summary Footer */}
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
