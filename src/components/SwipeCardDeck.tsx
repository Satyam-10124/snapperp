import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { RefreshCw, Sparkles, Info, CandlestickChart, ChevronRight, Zap, ShieldAlert } from "lucide-react";
import {
  buildAssetPlaybookVariants,
  buildScalpPlan,
  buildSmartRiskPresets,
  formatShortUsd,
  type AssetCategory,
  type ComputedScalpPlan,
  type MarketWallSnapshot,
  type PlaybookVariantId,
} from "../lib/wall-scanner";
import WallMeter from "./WallMeter";
import CandleChart from "./CandleChart";
import { Bolt, Stat, fmtPx } from "./Bits";
import Teddy from "./Teddy";
import CoinBuddy from "./CoinBuddy";

const RR_PRESETS = [
  { r: 1.8, label: "Scalp 1.8R" },
  { r: 2.25, label: "Std 2.25R" },
  { r: 3.0, label: "Run 3.0R" },
];

function tedCommentary(m: MarketWallSnapshot): string {
  if (m.blocked) return `5-Pillar Shield: ${m.verdict || "Wait for cleaner regime"}.`;
  const sc = m.pillarScore ?? m.compositeWallPct;
  if (Math.abs(sc) >= 34) {
    return `★ 5-Pillar A+ ${m.side}! Score ${sc >= 0 ? "+" : ""}${sc.toFixed(0)} · ATR-sized.`;
  }
  if (m.category === "metals") return `Macro Gold/Silver book: ${m.compositeWallPct >= 0 ? "+" : ""}${Math.round(m.compositeWallPct)}% wall on Lighter.`;
  if (m.category === "stocks") return `24/7 US Equity wall on ${m.symbol}: ${m.compositeWallPct >= 0 ? "+" : ""}${Math.round(m.compositeWallPct)}%.`;
  if (m.side === "LONG") {
    return `5-venue bids +${Math.round(m.compositeWallPct)}% · RSI1h ${m.rsi1h ?? 50}.`;
  }
  return `5-venue asks ${Math.round(m.compositeWallPct)}% · RSI1h ${m.rsi1h ?? 50}.`;
}

export default function SwipeCardDeck({
  markets,
  selectedSymbol,
  onSelectSymbol,
  mids,
  loading,
  mode,
  liveVenue,
  lighterAvailable,
  hasLighterKey,
  onActivateLighterOneTap,
  liveAccountValue,
  riskUsd,
  setRiskUsd,
  targetR,
  setTargetR,
  variantId,
  setVariantId,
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
  lighterAvailable: number;
  hasLighterKey: boolean;
  onActivateLighterOneTap: () => Promise<void>;
  liveAccountValue?: number;
  riskUsd: number;
  setRiskUsd: (r: number) => void;
  targetR: number;
  setTargetR: (r: number) => void;
  variantId: PlaybookVariantId;
  setVariantId: (v: PlaybookVariantId) => void;
  busy: boolean;
  onSnap: (plan: ComputedScalpPlan) => Promise<void>;
  onRefresh: () => void;
  onSwipeSound: () => void;
}) {
  const [cardView, setCardView] = useState<"default" | "chart" | "book">("default");
  const [catFilter, setCatFilter] = useState<"aplus" | "all" | AssetCategory>("aplus");
  const [customRiskDraft, setCustomRiskDraft] = useState<string>("");
  const [overrideArmedSym, setOverrideArmedSym] = useState<string | null>(null);

  useEffect(() => {
    setOverrideArmedSym(null);
  }, [selectedSymbol]);

  const aPlusMarkets = markets.filter((m) => !m.blocked && (m.verdict || "").startsWith("★"));
  const filteredMarkets =
    catFilter === "aplus"
      ? aPlusMarkets.length
        ? aPlusMarkets
        : markets.filter((m) => !m.blocked)
      : catFilter === "all"
        ? markets
        : markets.filter((m) => m.category === catFilter);
  const deckMarkets = filteredMarkets.length ? filteredMarkets : markets;
  const foundIdx = deckMarkets.findIndex((m) => m.symbol === selectedSymbol);
  const safeIdx = foundIdx >= 0 ? foundIdx : 0;
  const topSym = deckMarkets[safeIdx]?.symbol;

  // Keep parent selectedSymbol (and right-hand TradingView chart!) 100% synced with the active ★ A+ card
  useEffect(() => {
    if (topSym && foundIdx < 0 && topSym !== selectedSymbol) {
      onSelectSymbol(topSym);
    }
  }, [topSym, foundIdx, selectedSymbol, onSelectSymbol]);

  if (loading && markets.length === 0) {
    return (
      <div className="px-5 pt-16 pb-28 flex flex-col items-center gap-4 text-center">
        <div className="w-28 h-28 rounded-full bg-lilac border-[2.5px] border-ink flex items-center justify-center animate-float">
          <Teddy size={84} mood="idle" />
        </div>
        <div className="font-display font-bold text-xl">5-Pillar Engine scanning 18 markets…</div>
        <p className="text-xs font-bold text-muted max-w-[270px]">
          Computing 5-venue walls, Coinbase Spot, 15m CVD, 1h RSI, 15m ATR &amp; Kalshi/Polymarket macro across Crypto, Gold &amp; US Stocks.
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

  const market = deckMarkets[safeIdx];
  const liveMid = mids[market.symbol] || market.livePx;
  const liveMarket = { ...market, livePx: liveMid };
  const maxNotionalCap =
    mode === "LIVE" && liveAccountValue && liveAccountValue > 0
      ? Math.max(12, liveAccountValue * Math.min(market.maxLeverage || 10, 8) * 0.85)
      : undefined;
  const riskChips = buildSmartRiskPresets(
    liveMarket,
    maxNotionalCap,
    mode === "LIVE" ? liveAccountValue : 1000
  );
  const feeBpsRt = mode === "LIVE" && liveVenue === "hyperliquid" ? 8.64 : 0;
  // Auto-snap effective risk to max reachable when live balance caps below current riskUsd
  const maxChipVal = riskChips.length > 0 ? riskChips[riskChips.length - 1].value : 10;
  const effectiveRiskUsd =
    maxNotionalCap && riskUsd > maxChipVal * 1.05 && !customRiskDraft
      ? maxChipVal
      : riskUsd;
  const playbookVariants = buildAssetPlaybookVariants(
    liveMarket,
    effectiveRiskUsd,
    maxNotionalCap,
    feeBpsRt
  );
  const activeVariant =
    playbookVariants.find((v) => v.id === variantId) || playbookVariants[0];
  const plan =
    variantId === "flagship"
      ? buildScalpPlan(liveMarket, effectiveRiskUsd, maxNotionalCap, {
          targetR,
          feeBpsRoundTrip: feeBpsRt,
        })
      : activeVariant.plan;
  const isLong = plan.market.side === "LONG";
  const isBlockedCard = Boolean(market.blocked) && variantId !== "fade";
  const isOverrideArmed = isBlockedCard && overrideArmedSym === market.symbol;

  const attemptSnap = () => {
    if (mode === "LIVE" && liveVenue === "lighter" && !hasLighterKey) {
      void onActivateLighterOneTap();
      return;
    }
    if (isBlockedCard && !isOverrideArmed) {
      setOverrideArmedSym(market.symbol);
      onSwipeSound();
      return;
    }
    setOverrideArmedSym(null);
    void onSnap(plan);
  };

  const skip = () => {
    onSwipeSound();
    const nextMarket = deckMarkets[(safeIdx + 1) % deckMarkets.length];
    onSelectSymbol(nextMarket.symbol);
  };

  const selectCoin = (sym: string) => {
    onSwipeSound();
    onSelectSymbol(sym);
  };

  return (
    <div className="px-4 sm:px-5 lg:px-0">
      {/* Asset Class & ★ A+ Quality Filter Row */}
      <div className="flex gap-1.5 pt-2 pb-1 overflow-x-auto no-scrollbar">
        {(
          [
            { id: "aplus", label: `★ A+ (${aPlusMarkets.length})` },
            { id: "all", label: "All 18" },
            { id: "crypto", label: "🔥 Crypto" },
            { id: "metals", label: "🥇 Gold" },
            { id: "stocks", label: "📈 Stocks" },
          ] as const
        ).map((c) => (
          <button
            key={c.id}
            onClick={() => {
              setCatFilter(c.id);
              const list =
                c.id === "aplus"
                  ? aPlusMarkets.length
                    ? aPlusMarkets
                    : markets
                  : c.id === "all"
                    ? markets
                    : markets.filter((m) => m.category === c.id);
              if (list[0]) onSelectSymbol(list[0].symbol);
            }}
            className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-black border-2 border-ink press ${
              catFilter === c.id
                ? c.id === "aplus"
                  ? "bg-long text-ink"
                  : "bg-lemon text-ink"
                : "bg-white text-muted"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Scrollable coin switcher pills with live side dot */}
      <div className="flex gap-1.5 pt-1 pb-1 overflow-x-auto no-scrollbar">
        {deckMarkets.map((c, i) => {
          const active = i === safeIdx;
          const longDot = c.side === "LONG";
          return (
            <button
              key={c.symbol}
              onClick={() => selectCoin(c.symbol)}
              className={`shrink-0 h-9 px-2.5 rounded-[13px] font-extrabold text-[12.5px] sticker-sm press flex items-center gap-1.5 ${
                active ? "bg-aqua text-ink" : "bg-white text-ink"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full border border-ink ${
                  c.blocked ? "bg-lemon" : longDot ? "bg-long" : "bg-short"
                }`}
              />
              {c.symbol}
              {(c.verdict || "").startsWith("★") && <span className="text-[10px]">★</span>}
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
            onSnap={attemptSnap}
          >
            {/* Card Header */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <CoinBuddy
                  symbol={market.symbol}
                  category={market.category}
                  mood={
                    market.blocked
                      ? "worried"
                      : (market.verdict || "").startsWith("★")
                        ? "happy"
                        : market.verdict === "WAIT"
                          ? "sleepy"
                          : "idle"
                  }
                  size={46}
                />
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

            {/* Ted's Live Vibe / Active Variant Thesis Callout */}
            <div className="bg-lilac rounded-2xl px-3 py-2 border-2 border-ink flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-ink" />
                <span className="font-extrabold text-[11.5px] leading-snug truncate">
                  {variantId === "flagship" ? tedCommentary(market) : activeVariant.thesis}
                </span>
              </div>
              <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-white border border-ink">
                {variantId === "flagship" ? market.vibeTag : `${activeVariant.badge} · ${activeVariant.horizon}`}
              </span>
            </div>

            {/* 8-Variant Institutional Trade Playbook Strip (Single Asset -> 8 Live Strategies!) */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-0.5 px-0.5" onPointerDown={(e) => e.stopPropagation()}>
              {playbookVariants.map((v) => {
                const active = v.id === variantId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setVariantId(v.id);
                      if (v.id === "flagship") setTargetR(2.25);
                      onSwipeSound();
                    }}
                    title={`${v.name} (${v.horizon}) — ${v.thesis}`}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-black border-[1.5px] border-ink press ${
                      active
                        ? v.contrarian
                          ? "bg-short text-ink shadow-[1.5px_1.5px_0_#16122b]"
                          : "bg-aqua text-ink shadow-[1.5px_1.5px_0_#16122b]"
                        : "bg-ground text-ink/80"
                    }`}
                  >
                    {v.badge}
                  </button>
                );
              })}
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
                  hasBinance={market.category === "crypto" && market.symbol !== "HYPE"}
                />

                {/* Mode 2: 5-Pillar Quant Breakdown OR Entry/Stop/Target */}
                {cardView === "book" ? (
                  <div className="bg-ground rounded-2xl border-2 border-ink p-3 flex flex-col gap-1.5 text-[11.5px] font-extrabold">
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">5-Pillar Score · Verdict</span>
                      <span className="font-mono text-ink">
                        {(market.pillarScore ?? 0) >= 0 ? "+" : ""}
                        {(market.pillarScore ?? 0).toFixed(1)} · {market.verdict || "SCAN"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Coinbase Spot · 15m CVD</span>
                      <span className="font-mono">
                        {market.cbImbPct != null ? `${market.cbImbPct >= 0 ? "+" : ""}${market.cbImbPct}%` : "n/a"} ·{" "}
                        {market.cvd15mPct != null ? `${market.cvd15mPct >= 0 ? "+" : ""}${market.cvd15mPct}%` : "n/a"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">1h RSI · 15m ATR</span>
                      <span className="font-mono">
                        {market.rsi1h ?? 50} · {market.atr15Pct ?? 0.8}%
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Funding · OI</span>
                      <span className="font-mono">
                        {market.fundingAnnPct >= 0 ? "+" : ""}
                        {market.fundingAnnPct.toFixed(1)}% · ${market.oiUsdM.toFixed(0)}M
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Key Walls (B / A)</span>
                      <span className="font-mono truncate">
                        {market.keyBidWall} / {market.keyAskWall}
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

            {/* Risk Chips ($5 -> $5M Equity-Calibrated + Custom $ Risk Input!) */}
            <div>
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-muted mb-1.5">
                <span className="truncate">
                  Risk per snap
                  {mode === "LIVE" && liveAccountValue ? ` · ${formatShortUsd(plan.marginUsd)} margin` : ""}
                </span>
                <span className="text-[10.5px] font-mono shrink-0">
                  {plan.size} {market.symbol} ({formatShortUsd(plan.notionalUsd)} · {plan.leverage}×)
                </span>
              </div>
              <div className="flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
                <div className={`flex-1 grid gap-1.5 ${riskChips.length === 3 ? "grid-cols-3" : riskChips.length === 2 ? "grid-cols-2" : "grid-cols-4"}`}>
                  {riskChips.map((chip) => {
                    const isActive = !customRiskDraft && Math.abs(chip.value - effectiveRiskUsd) < Math.max(0.03, chip.value * 0.03);
                    return (
                      <button
                        key={`${chip.label}-${chip.value}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCustomRiskDraft("");
                          setRiskUsd(chip.value);
                          onSwipeSound();
                        }}
                        aria-pressed={isActive}
                        className={`h-11 rounded-[13px] font-display font-semibold text-[13.5px] leading-tight border-[2.5px] press flex flex-col items-center justify-center ${
                          isActive
                            ? "bg-lemon border-ink shadow-[2px_2px_0_#16122b]"
                            : "bg-white border-[#C9BFEE]"
                        }`}
                      >
                        <span>{chip.label}</span>
                        {chip.sublabel && (
                          <span className="text-[8.5px] font-black text-muted uppercase tracking-wide">
                            {chip.sublabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Custom $ Risk Box (Works seamlessly from $0.25 to $100,000+!) */}
                <div className="relative w-[72px] shrink-0">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-black text-muted">$</span>
                  <input
                    type="number"
                    min={0.1}
                    step="any"
                    value={customRiskDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setCustomRiskDraft(raw);
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed) && parsed > 0) {
                        setRiskUsd(parsed);
                      }
                    }}
                    placeholder="Amt"
                    aria-label="Custom risk in USD"
                    className={`w-full h-11 pl-5 pr-1.5 rounded-[13px] border-[2.5px] font-mono font-bold text-[11.5px] bg-ground ${
                      customRiskDraft ? "border-ink bg-lemon/30" : "border-[#C9BFEE]"
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Whale Book-Depth Impact Guard (>10% of ±0.5% book depth -> Auto 50/50 Split Limit+Market!) */}
            {plan.useSplitExecution && (
              <div className="bg-lemon/80 rounded-2xl border-2 border-ink px-2.5 py-1.5 text-[10.5px] font-black text-ink flex items-center justify-between gap-2">
                <span>
                  🐳 Impact Guard ({plan.bookImpactPct}% of book) · Auto 50/50 Split!
                </span>
                <span className="font-mono shrink-0">
                  50% Lim {fmtPx(plan.splitLimitPx, market.pxDecimals)}
                </span>
              </div>
            )}

            {/* Target Style (Scalp 1.8R / Std 2.25R / Runner 3.0R) */}
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-extrabold text-muted shrink-0">Target R:R</span>
              <div className="flex items-center gap-1">
                {RR_PRESETS.map((p) => {
                  const on = Math.abs(targetR - p.r) < 0.05;
                  return (
                    <button
                      key={p.r}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTargetR(p.r);
                        onSwipeSound();
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-black border-[1.5px] border-ink press ${
                        on ? "bg-aqua text-ink" : "bg-white text-muted"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ice-Blue Net Payoff & Real Fee Bar */}
            <div className="bg-ice rounded-[14px] px-2.5 py-2 border-2 border-ink flex flex-col gap-1">
              <div className="flex justify-between items-center gap-1 text-[12px] font-extrabold">
                <span>
                  Loss <span className="text-short-ink">-${plan.netRiskUsd.toFixed(2)}</span>
                </span>
                <span>
                  Net TP <span className="text-long-ink">+${plan.netRewardUsd.toFixed(2)}</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-ink text-[#5B4A9E] text-[11px]">
                  {plan.netRr.toFixed(2)}R
                </span>
              </div>
              {mode === "LIVE" && (
                <div className="flex justify-between items-center text-[10px] font-extrabold text-muted">
                  <span>
                    {liveVenue === "lighter" ? (
                      <span className="text-long-ink">⚡ Lighter Fee: $0.00 (0.00%!)</span>
                    ) : (
                      <span>💧 Est. HL Fee: ~${plan.estFeeUsd.toFixed(2)} RT</span>
                    )}
                  </span>
                  <span>
                    {liveVenue === "hyperliquid" && lighterAvailable >= 2
                      ? "Switch to Lighter in header to save fees!"
                      : `SL -${((Math.abs(plan.entryPx - plan.slPx) / plan.entryPx) * 100).toFixed(2)}%`}
                  </span>
                </div>
              )}
            </div>
          </SwipeableStickerCard>
        </AnimatePresence>
      </div>

      {/* Single Non-Duplicated Contextual Lighter 1-Tap Activation Strip (Only shown if Lighter selected & not yet activated) */}
      {mode === "LIVE" && liveVenue === "lighter" && !hasLighterKey && (
        <div className="mt-3 bg-lemon rounded-[18px] border-2 border-ink px-3 py-2.5 flex items-center justify-between gap-2 shadow-[2px_2px_0_#16122b]">
          <div className="min-w-0">
            <div className="text-[12px] font-black text-ink flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 shrink-0" /> Unlock 0.00%-Fee 1-Tap Trading
            </div>
            <div className="text-[10.5px] font-extrabold text-ink/80 truncate">
              {lighterAvailable > 0
                ? `$${lighterAvailable.toFixed(2)} ready on Lighter — sign 1 message (no key copy-paste!).`
                : "Sign 1 message to register a trading-only Lighter key."}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onActivateLighterOneTap()}
            className="shrink-0 h-9 px-3 rounded-[12px] bg-white border-2 border-ink font-display font-bold text-xs press"
          >
            {busy ? "Signing…" : "Enable 0%"}
          </button>
        </div>
      )}

      {/* Hard Institutional Shield Banner on BLOCKED Cards (Falling Knife / BTC Crash / Squeeze Risk) */}
      {isBlockedCard && (
        <div className="mt-3 bg-short-tint rounded-[18px] border-2 border-ink px-3 py-2 flex items-center gap-2 text-[11px] font-extrabold text-short-ink">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            <strong>Ted&apos;s Institutional Shield ({market.verdict}):</strong>{" "}
            {isOverrideArmed
              ? "Override armed — tap again to force this counter-regime snap."
              : "Counter-trend trap detected! Skip to a ★ A+ card or double-tap to override."}
          </span>
        </div>
      )}

      {/* Big Tactile Skip + Snap Action Row */}
      <div className="flex gap-2.5 pt-3.5">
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
          onClick={attemptSnap}
          disabled={busy}
          className={`flex-1 h-14 rounded-[20px] sticker press flex items-center justify-center gap-2 font-display font-bold text-[16.5px] text-ink ${
            mode === "LIVE" && liveVenue === "lighter" && !hasLighterKey
              ? "bg-lemon"
              : isBlockedCard && !isOverrideArmed
                ? "bg-lemon"
                : isLong
                  ? "bg-long"
                  : "bg-short"
          }`}
        >
          {isBlockedCard && !isOverrideArmed ? <ShieldAlert className="w-4 h-4" /> : <Bolt />}
          {busy
            ? "Working…"
            : mode === "LIVE" && liveVenue === "lighter" && !hasLighterKey
              ? "Activate Lighter 0% (1-Tap)"
              : isBlockedCard && !isOverrideArmed
                ? `Shield: ${market.verdict} (Override?)`
                : isOverrideArmed
                  ? `Confirm Forced ${isLong ? "Long" : "Short"}`
                  : mode === "PAPER"
                    ? `Practice ${isLong ? "Long" : "Short"}`
                    : plan.useSplitExecution
                      ? `Split Snap ${isLong ? "Long" : "Short"} · ${liveVenue === "lighter" ? "0%" : "HL"}`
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
