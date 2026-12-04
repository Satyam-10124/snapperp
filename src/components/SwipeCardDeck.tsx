import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { RefreshCw, Sparkles, Info, CandlestickChart, ChevronRight } from "lucide-react";
import { buildScalpPlan, type ComputedScalpPlan, type MarketWallSnapshot } from "../lib/wall-scanner";
import WallMeter from "./WallMeter";
import CandleChart from "./CandleChart";
import { Bolt, Stat, fmtPx } from "./Bits";
import Teddy from "./Teddy";

const RISK_CHIPS = [1, 2, 5, 10];

function tedCommentary(m: MarketWallSnapshot): string {
  const abs = Math.abs(m.compositeWallPct);
  if (m.side === "LONG") {
    if (abs >= 30) return `Massive +${Math.round(m.compositeWallPct)}% bid wall! Ted smells a bounce.`;
    if (m.takerBuy5mPct >= 56) return `Buyers rushing in (${Math.round(m.takerBuy5mPct)}% taker flow).`;
    return `Clean bid shelf stacking below ${m.symbol}.`;
  }
  if (abs >= 30) return `Heavy ${Math.round(m.compositeWallPct)}% ask ceiling capping ${m.symbol}!`;
  if (m.takerBuy5mPct <= 44) return `Sellers hitting bids (${Math.round(100 - m.takerBuy5mPct)}% sell wave).`;
  return `Ask wall leaning down across books on ${m.symbol}.`;
}

export default function SwipeCardDeck({
  markets,
  selectedSymbol,
  onSelectSymbol,
  mids,
  loading,
  mode,
  liveVenue,
  onChangeLiveVenue,
  lighterAvailable,
  hlAvailable,
  liveAccountValue,
  riskUsd,
  setRiskUsd,
  busy,
  onSnap,
  onRefresh,
  onSwipeSound,
}: {
  markets: MarketWallSnapshot[];
  selectedSymbol: string;
  onSelectSymbol: (sym: string) => void;
  mids: Record<string, number>;
  loading: boolean;
  mode: "PAPER" | "LIVE";
  liveVenue: "lighter" | "hyperliquid";
  onChangeLiveVenue: (v: "lighter" | "hyperliquid") => void;
  lighterAvailable: number;
  hlAvailable: number;
  liveAccountValue?: number;
  riskUsd: number;
  setRiskUsd: (r: number) => void;
  busy: boolean;
  onSnap: (plan: ComputedScalpPlan) => Promise<void>;
  onRefresh: () => void;
  onSwipeSound: () => void;
}) {
  const [cardView, setCardView] = useState<"default" | "chart" | "book">("default");

  if (loading && markets.length === 0) {
    return (
      <div className="px-5 pt-16 pb-28 flex flex-col items-center gap-4 text-center">
        <div className="w-28 h-28 rounded-full bg-lilac border-[2.5px] border-ink flex items-center justify-center animate-float">
          <Teddy size={84} mood="idle" />
        </div>
        <div className="font-display font-bold text-xl">Ted is sniffing the 3-DEX walls…</div>
        <p className="text-xs font-bold text-muted max-w-[260px]">
          Scanning live Binance, Hyperliquid &amp; Lighter order books for the cleanest setups.
        </p>
      </div>
    );
  }

  if (markets.length === 0) {
    return (
      <div className="px-5 pt-16 pb-28 flex flex-col items-center gap-4 text-center">
        <Teddy size={100} mood="sad" />
        <div className="font-display font-bold text-xl">Order books are napping</div>
        <button
          onClick={onRefresh}
          className="h-12 px-6 rounded-[18px] bg-lemon sticker press font-display font-bold text-base inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" /> Re-scan walls
        </button>
      </div>
    );
  }

  const foundIdx = markets.findIndex((m) => m.symbol === selectedSymbol);
  const safeIdx = foundIdx >= 0 ? foundIdx : 0;
  const market = markets[safeIdx];
  const liveMid = mids[market.symbol] || market.livePx;
  const liveMarket = { ...market, livePx: liveMid };
  const maxNotionalCap =
    mode === "LIVE" && liveAccountValue && liveAccountValue > 0
      ? Math.max(12, liveAccountValue * Math.min(market.maxLeverage || 10, 8) * 0.85)
      : undefined;
  const plan = buildScalpPlan(liveMarket, riskUsd, maxNotionalCap);
  const isLong = market.side === "LONG";

  const skip = () => {
    onSwipeSound();
    const nextMarket = markets[(safeIdx + 1) % markets.length];
    onSelectSymbol(nextMarket.symbol);
  };

  const selectCoin = (sym: string) => {
    onSwipeSound();
    onSelectSymbol(sym);
  };

  return (
    <div className="px-4 sm:px-5 lg:px-0">
      {/* Scrollable coin switcher pills with live side dot */}
      <div className="flex gap-1.5 pt-2 pb-1 overflow-x-auto no-scrollbar">
        {markets.map((c, i) => {
          const active = i === safeIdx;
          const longDot = c.side === "LONG";
          return (
            <button
              key={c.symbol}
              onClick={() => selectCoin(c.symbol)}
              className={`shrink-0 h-10 px-3 rounded-[14px] font-extrabold text-[13px] sticker-sm press flex items-center gap-1.5 ${
                active ? "bg-aqua text-ink" : "bg-white text-ink"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full border border-ink ${
                  longDot ? "bg-long" : "bg-short"
                }`}
              />
              {c.symbol}
              {i === 0 && <span className="text-[10px]">🔥</span>}
            </button>
          );
        })}
      </div>

      {/* Stacked Sticker Swipe Deck */}
      <div className="relative mt-2.5 w-full">
        <div className="absolute inset-x-3.5 top-3 -bottom-2.5 bg-lilac-deep rounded-blob border-2 border-ink pointer-events-none" />
        <div className="absolute inset-x-1.5 top-1.5 -bottom-1 bg-lilac rounded-blob border-2 border-ink pointer-events-none" />

        <AnimatePresence mode="popLayout">
          <SwipeableStickerCard
            key={`${market.symbol}-${safeIdx}`}
            isLong={isLong}
            onSkip={skip}
            onSnap={() => onSnap(plan)}
          >
            {/* Card Header */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-11 h-11 shrink-0 rounded-[14px] border-2 border-ink flex items-center justify-center font-display font-bold text-[13.5px] ${
                    isLong ? "bg-long-tint text-long-ink" : "bg-short-tint text-short-ink"
                  }`}
                >
                  {market.symbol}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display font-bold text-[18px] leading-tight">
                      {market.symbol}-PERP
                    </span>
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-ground border border-ink/25 text-muted">
                      {market.confidence}%
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] font-extrabold">
                    <span className="text-ink font-mono">{fmtPx(liveMid, market.pxDecimals)}</span>
                    <span className={market.chg24hPct >= 0 ? "text-long-ink" : "text-short-ink"}>
                      {market.chg24hPct >= 0 ? "+" : ""}
                      {market.chg24hPct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCardView((v) => (v === "chart" ? "default" : "chart"));
                  }}
                  title="Toggle live candlestick chart"
                  className={`w-8 h-8 rounded-full border-2 border-ink flex items-center justify-center press ${
                    cardView === "chart" ? "bg-aqua" : "bg-ground"
                  }`}
                >
                  <CandlestickChart className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCardView((v) => (v === "book" ? "default" : "book"));
                  }}
                  title="Toggle 3-DEX order book details"
                  className={`w-8 h-8 rounded-full border-2 border-ink flex items-center justify-center press ${
                    cardView === "book" ? "bg-lemon" : "bg-ground"
                  }`}
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
                <span
                  className={`chip ${
                    isLong ? "bg-long-tint text-long-ink" : "bg-short-tint text-short-ink"
                  }`}
                >
                  {market.side}
                </span>
              </div>
            </div>

            {/* Ted's Live Vibe Callout */}
            <div className="bg-lilac rounded-2xl px-3 py-2 border-2 border-ink flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-ink" />
                <span className="font-extrabold text-[12px] leading-snug truncate">
                  {tedCommentary(market)}
                </span>
              </div>
              <span className="shrink-0 text-[10.5px] font-black px-2 py-0.5 rounded-full bg-white border border-ink">
                {market.vibeTag}
              </span>
            </div>

            {/* Mode 1: Inline Live Candle Chart inside the card! */}
            {cardView === "chart" ? (
              <div onPointerDown={(e) => e.stopPropagation()}>
                <CandleChart
                  symbol={market.symbol}
                  pxDecimals={market.pxDecimals}
                  livePx={liveMid}
                  entryPx={plan.entryPx}
                  slPx={plan.slPx}
                  tpPx={plan.tpPx}
                  side={market.side}
                  compact
                />
              </div>
            ) : (
              <>
                {/* 3-DEX Tug-of-War Wall Meter */}
                <WallMeter
                  compositeWallPct={market.compositeWallPct}
                  bnImbPct={market.bnImbPct}
                  hlImbPct={market.hlImbPct}
                  ltImbPct={market.ltImbPct}
                  hasBinance={market.symbol !== "HYPE"}
                />

                {/* Mode 2: Book details OR Entry/Stop/Target */}
                {cardView === "book" ? (
                  <div className="bg-ground rounded-2xl border-2 border-ink p-3 flex flex-col gap-1.5 text-xs font-extrabold">
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Key Bid Shelf</span>
                      <span className="text-long-ink font-mono truncate">{market.keyBidWall}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Key Ask Ceiling</span>
                      <span className="text-short-ink font-mono truncate">{market.keyAskWall}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">5m Taker Buy Flow</span>
                      <span className="font-mono">{market.takerBuy5mPct.toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Funding · OI</span>
                      <span className="font-mono">
                        {market.fundingAnnPct >= 0 ? "+" : ""}
                        {market.fundingAnnPct.toFixed(1)}% · ${market.oiUsdM.toFixed(0)}M
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Auto-Ratchet BE+</span>
                      <span className="text-long-ink font-mono">
                        {fmtPx(plan.beTriggerPx, market.pxDecimals)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <Stat label="Entry" value={fmtPx(plan.entryPx, market.pxDecimals)} />
                    <Stat label="Stop" value={fmtPx(plan.slPx, market.pxDecimals)} tone="stop" />
                    <Stat label="Target" value={fmtPx(plan.tpPx, market.pxDecimals)} tone="target" />
                  </div>
                )}
              </>
            )}

            {/* Risk Chips */}
            <div>
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-muted mb-1.5">
                <span className="truncate">How much can Ted risk?</span>
                <span className="text-[10.5px] font-mono shrink-0">
                  {plan.size} {market.symbol} (${plan.notionalUsd.toFixed(0)})
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {RISK_CHIPS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRiskUsd(v);
                      onSwipeSound();
                    }}
                    aria-pressed={v === riskUsd}
                    className={`h-11 rounded-[14px] font-display font-semibold text-base border-[2.5px] press ${
                      v === riskUsd
                        ? "bg-lemon border-ink shadow-[2px_2px_0_#16122b]"
                        : "bg-white border-[#C9BFEE]"
                    }`}
                  >
                    ${v}
                  </button>
                ))}
              </div>
            </div>

            {/* Ice-Blue Risk / Reward Bar */}
            <div className="flex justify-between items-center gap-1 bg-ice rounded-[14px] px-2.5 py-2 text-[12px] font-extrabold border-2 border-ink">
              <span>
                Loss <span className="text-short-ink">-${plan.riskUsd.toFixed(2)}</span>
              </span>
              <span>
                Target <span className="text-long-ink">+${plan.rewardUsd.toFixed(2)}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white border border-ink text-[#5B4A9E] text-[11px]">
                {plan.rr.toFixed(2)}R
              </span>
            </div>
          </SwipeableStickerCard>
        </AnimatePresence>
      </div>

      {/* Real Mode Execution Venue Picker (Lighter 0% Fee vs Hyperliquid L1) */}
      {mode === "LIVE" && (
        <div className="grid grid-cols-2 gap-2 pt-3">
          <button
            type="button"
            onClick={() => onChangeLiveVenue("lighter")}
            className={`px-3 py-2 rounded-[16px] border-2 border-ink text-left press transition-colors ${
              liveVenue === "lighter"
                ? "bg-long-tint shadow-[2px_2px_0_#16122b]"
                : "bg-white opacity-80"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-black">
              <span>⚡ Lighter</span>
              <span className="px-1.5 py-0.5 rounded-full bg-lemon border border-ink text-[9.5px]">
                0% FEE
              </span>
            </div>
            <div className="text-[10.5px] font-extrabold text-long-ink mt-0.5">
              Free ${lighterAvailable.toFixed(2)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeLiveVenue("hyperliquid")}
            className={`px-3 py-2 rounded-[16px] border-2 border-ink text-left press transition-colors ${
              liveVenue === "hyperliquid"
                ? "bg-aqua shadow-[2px_2px_0_#16122b]"
                : "bg-white opacity-80"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-black">
              <span>💧 Hyperliquid</span>
              <span className="text-[9.5px] font-bold text-muted">L1</span>
            </div>
            <div className="text-[10.5px] font-extrabold text-ink mt-0.5">
              Free ${hlAvailable.toFixed(2)}
            </div>
          </button>
        </div>
      )}

      {/* Big Tactile Skip + Snap Action Row */}
      <div className="flex gap-2.5 pt-4">
        <button
          onClick={skip}
          aria-label="Skip card"
          title="Skip to next wall"
          className="w-14 h-14 rounded-[20px] bg-white sticker press flex items-center justify-center shrink-0"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="#56507A" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
        </button>

        <button
          onClick={() => onSnap(plan)}
          disabled={busy}
          className={`flex-1 h-14 rounded-[20px] sticker press flex items-center justify-center gap-2 font-display font-bold text-[18px] text-ink ${
            isLong ? "bg-long" : "bg-short"
          }`}
        >
          <Bolt />
          {busy
            ? "Snapping…"
            : mode === "PAPER"
              ? `Practice ${isLong ? "Long" : "Short"}`
              : `Snap ${isLong ? "Long" : "Short"} · ${liveVenue === "lighter" ? "0% Fee" : "HL"}`}
        </button>
      </div>

      <div className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-muted pt-2.5 pb-28 lg:pb-6 text-center px-4">
        <span>
          {mode === "PAPER"
            ? "PRACTICE ARENA: Play money only · real money is completely isolated."
            : liveVenue === "lighter"
              ? "REAL USDC on Lighter L2: 0.00% maker & taker fees + native exchange OCO SL/TP."
              : "REAL USDC on Hyperliquid L1: 1-Tap session agent + atomic exchange SL/TP."}
        </span>
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-0.5 underline text-ink shrink-0"
          title="Refresh 3-DEX books"
        >
          <ChevronRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

function SwipeableStickerCard({
  children,
  isLong,
  onSkip,
  onSnap,
}: {
  children: ReactNode;
  isLong: boolean;
  onSkip: () => void;
  onSnap: () => void;
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-11, 11]);
  const snapOpacity = useTransform(x, [35, 115], [0, 1]);
  const skipOpacity = useTransform(x, [-115, -35], [1, 0]);

  return (
    <motion.div
      className="relative w-full max-w-full overflow-hidden bg-white rounded-blob sticker p-4 flex flex-col gap-3 touch-pan-y select-none cursor-grab active:cursor-grabbing"
      style={{ x, rotate }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.55}
      onDragEnd={(_, info) => {
        if (info.offset.x > 115) onSnap();
        else if (info.offset.x < -115) onSkip();
      }}
      initial={{ scale: 0.94, opacity: 0, y: 14 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      exit={{ x: -290, opacity: 0, rotate: -12 }}
      transition={{ type: "spring", stiffness: 390, damping: 30 }}
    >
      <motion.div
        style={{ opacity: snapOpacity }}
        className={`pointer-events-none absolute top-5 left-5 z-20 px-3 py-1 rounded-xl border-[2.5px] border-ink font-display font-bold text-lg -rotate-12 shadow-[3px_3px_0_#16122b] ${
          isLong ? "bg-long text-ink" : "bg-short text-ink"
        }`}
      >
        ⚡ SNAP {isLong ? "LONG!" : "SHORT!"}
      </motion.div>

      <motion.div
        style={{ opacity: skipOpacity }}
        className="pointer-events-none absolute top-5 right-5 z-20 px-3 py-1 rounded-xl border-[2.5px] border-ink bg-lemon text-ink font-display font-bold text-lg rotate-12 shadow-[3px_3px_0_#16122b]"
      >
        NEXT →
      </motion.div>

      {children}
    </motion.div>
  );
}
