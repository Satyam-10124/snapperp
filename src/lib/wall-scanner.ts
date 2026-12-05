export type AssetCategory = "crypto" | "metals" | "stocks";

export interface MacroRegimeSnapshot {
  fearGreed: { value: number; label: string };
  sessionRegime: "US SHIELD" | "GOLDEN WINDOW";
  kalshiTop: { label: string; prob: number; vol: number } | null;
  polymarketTop: { question: string; yesProb: number } | null;
  updatedAt: string;
}

export interface MarketWallSnapshot {
  symbol: string;
  category: AssetCategory;
  hlCoin?: string;
  hlExecutable?: boolean;
  hlOnlyIsolated?: boolean;
  lighterMarketId?: number;
  hlAssetIndex: number;
  szDecimals: number;
  maxLeverage: number;
  pxDecimals: number;
  minSlPct?: number;
  livePx: number;
  chg24hPct: number;
  fundingAnnPct: number;
  oiUsdM: number;
  bookDepthUsd?: number;
  trend15m?: "UP" | "DOWN" | "FLAT";
  trend5m?: "UP" | "DOWN" | "FLAT";
  timeframeTag?: "15m" | "5m";
  isAPlus?: boolean;
  thesis?: string;
  bnImbPct: number;
  hlImbPct: number;
  ltImbPct: number;
  bybImbPct?: number | null;
  cbImbPct?: number | null;
  cvd15mPct?: number | null;
  cvd15mUsd?: number | null;
  rsi4h?: number;
  ema4h20?: number;
  atr4hPct?: number;
  support4h?: number;
  resistance4h?: number;
  pos7dPct?: number;
  distSupportPct?: number;
  distResistancePct?: number;
  rsi1h?: number;
  rsi15m?: number;
  atr15?: number;
  atr15Pct?: number;
  activeVenues?: number;
  compositeWallPct: number;
  pillarScore?: number;
  verdict?: string;
  blocked?: boolean;
  takerBuy5mPct: number;
  keyBidWall: string;
  keyAskWall: string;
  side: "LONG" | "SHORT";
  vibeTag: string;
  confidence: number;
}

export interface ComputedScalpPlan {
  market: MarketWallSnapshot;
  riskUsd: number;
  rewardUsd: number;
  estFeeUsd: number;
  netRiskUsd: number;
  netRewardUsd: number;
  rr: number;
  netRr: number;
  marginUsd: number;
  leverage: number;
  notionalUsd: number;
  size: number;
  entryPx: number;
  slPx: number;
  tpPx: number;
  beTriggerPx: number;
  isCappedByBalance: boolean;
  maxRiskUsd: number;
  bookImpactPct: number;
  useSplitExecution: boolean;
  splitLimitPx: number;
}

export interface RiskPresetChip {
  value: number;
  label: string;
  sublabel?: string;
}

export function formatShortUsd(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)}M`;
  if (v >= 10_000) return `$${Math.round(v / 1000)}k`;
  if (v >= 1_000) return `$${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
  if (v >= 10) return `$${Math.round(v)}`;
  if (v >= 1) return `$${v.toFixed(2).replace(/\.00$/, "")}`;
  return `$${v.toFixed(2)}`;
}

export function formatHlPrice(px: number, pxDecimals: number): string {
  if (!Number.isFinite(px) || px <= 0) return "0";
  const sig = Number(px.toPrecision(5));
  return Number(sig.toFixed(pxDecimals)).toString();
}

export function computeAssetSlPct(market: MarketWallSnapshot): number {
  const minSl =
    market.minSlPct ||
    (market.category === "metals" ? 0.0048 : market.category === "stocks" ? 0.0068 : 0.0095);
  // Quant v6.3.0 (Audit Fix): 1.45× 15m ATR floor so normal intraday wicks don't hunt SL
  const atrPct = market.atr15 && market.livePx > 0 ? (market.atr15 * 1.45) / market.livePx : minSl;
  return Math.max(minSl, Math.min(0.032, atrPct));
}

function roundNiceUsd(v: number): number {
  if (v >= 10_000) return Math.round(v / 500) * 500;
  if (v >= 1_000) return Math.round(v / 100) * 100;
  if (v >= 100) return Math.round(v / 10) * 10;
  if (v >= 20) return Math.round(v / 5) * 5;
  if (v >= 5) return Math.round(v);
  return Number(v.toFixed(2));
}

/**
 * Generates 4 genuinely distinct, reachable risk chips calibrated across ALL account tiers:
 * - $5–$50 micro wallets -> MIN / 40% / 70% / MAX reachable risk
 * - $50–$1k accounts -> $1 / $2 / $5 / $10
 * - $1k–$50k pro accounts -> 0.5% / 1% / 2% / 3% of live equity
 * - $50k–$5M+ whale accounts -> 0.25% / 0.5% / 1% / 2% of live equity
 */
export function buildSmartRiskPresets(
  market: MarketWallSnapshot,
  maxNotionalCap?: number,
  accountEquityUsd?: number
): RiskPresetChip[] {
  const slPct = computeAssetSlPct(market);
  const cap = maxNotionalCap && maxNotionalCap >= 11 ? Math.min(10_000_000, maxNotionalCap) : 25_000;
  const minRisk = Math.max(0.15, Number((12 * slPct).toFixed(2)));
  const maxRisk = Math.max(minRisk, Number((cap * slPct).toFixed(2)));

  // Tier 4: $50k – $5M+ Whale Equity -> 0.25% / 0.5% / 1% / 2% of equity
  if (accountEquityUsd && accountEquityUsd >= 50_000) {
    const pcts = [
      { p: 0.0025, s: "0.25%" },
      { p: 0.005, s: "0.5%" },
      { p: 0.01, s: "1%" },
      { p: 0.02, s: "2%" },
    ];
    return pcts.map(({ p, s }) => {
      const val = Math.min(maxRisk, Math.max(minRisk, roundNiceUsd(accountEquityUsd * p)));
      return { value: val, label: formatShortUsd(val), sublabel: s };
    });
  }

  // Tier 3: $1k – $50k Pro Equity -> 0.5% / 1% / 2% / 3% of equity
  if (accountEquityUsd && accountEquityUsd >= 1_000) {
    const pcts = [
      { p: 0.005, s: "0.5%" },
      { p: 0.01, s: "1%" },
      { p: 0.02, s: "2%" },
      { p: 0.03, s: "3%" },
    ];
    return pcts.map(({ p, s }) => {
      const val = Math.min(maxRisk, Math.max(minRisk, roundNiceUsd(accountEquityUsd * p)));
      return { value: val, label: formatShortUsd(val), sublabel: s };
    });
  }

  // Tier 2: $50 – $1k (or Practice $1k) -> clean $1 / $2 / $5 / $10 chips
  if (maxRisk >= 10) {
    return [1, 2, 5, 10].map((v) => ({ value: v, label: `$${v}` }));
  }

  // Tier 1: $5 – $50 Micro Live Accounts -> 4 distinct reachable steps up to MAX
  const span = Math.max(0.05, maxRisk - minRisk);
  const rawSteps = [minRisk, minRisk + span * 0.35, minRisk + span * 0.7, maxRisk];
  const pctLabels = ["MIN", "40%", "70%", "MAX"];
  const seen = new Set<number>();
  const chips: RiskPresetChip[] = [];

  for (let i = 0; i < rawSteps.length; i++) {
    const val = Number(rawSteps[i].toFixed(2));
    if (seen.has(val) && i < rawSteps.length - 1) continue;
    seen.add(val);
    chips.push({
      value: val,
      label: formatShortUsd(val),
      sublabel: pctLabels[i],
    });
  }
  return chips;
}

/**
 * Scientific 5-Pillar ATR-Structural Scalp Plan ($5 -> $5M safe!):
 * Scales cleanly without artificial $2.5k caps & activates Book-Depth Impact Guard (>10% of ±0.5% depth -> 50/50 Split)!
 */
export type PlaybookVariantId =
  | "flagship"
  | "micro"
  | "split"
  | "runner"
  | "safe2x"
  | "sniper"
  | "probe"
  | "fade";

export interface TradePlaybookVariant {
  id: PlaybookVariantId;
  badge: string;
  name: string;
  horizon: string;
  thesis: string;
  contrarian?: boolean;
  plan: ComputedScalpPlan;
}

export function buildScalpPlan(
  market: MarketWallSnapshot,
  riskUsd: number,
  maxNotionalCap?: number,
  options?: {
    targetR?: number;
    feeBpsRoundTrip?: number;
    slMult?: number;
    leverageCap?: number;
    forceSplit?: boolean;
    sideOverride?: "LONG" | "SHORT";
    anchorStructuralSr?: boolean;
  }
): ComputedScalpPlan {
  const baseSlPct = computeAssetSlPct(market);
  const slMult = Math.max(0.55, Math.min(2.2, options?.slMult ?? 1.0));
  const effSide = options?.sideOverride ?? market.side;
  const isLong = effSide === "LONG";
  const effectiveMarket = effSide === market.side ? market : { ...market, side: effSide };

  // Quant v6.3.0: Structural 4H Support/Resistance SL Anchor for Hold/Swing playbooks
  let slPct = Math.max(0.0042, Math.min(0.055, baseSlPct * slMult));
  if (options?.anchorStructuralSr && market.livePx > 0) {
    const pivot = isLong ? market.support4h : market.resistance4h;
    if (pivot && pivot > 0) {
      const structuralSlPx = isLong ? pivot * 0.994 : pivot * 1.006;
      const distPct = Math.abs(market.livePx - structuralSlPx) / market.livePx;
      if (distPct >= 0.012 && distPct <= 0.055) {
        slPct = distPct;
      }
    }
  }

  const targetR = Math.max(1.2, Math.min(4.0, options?.targetR ?? 1.85));
  const feeBpsRoundTrip = Math.max(0, options?.feeBpsRoundTrip ?? 0);
  let tpPct = slPct * targetR;

  // Quant v6.3.0: Snap TP just in front of real 4H overhead resistance / floor support if it still yields >= 1.35R
  if (market.livePx > 0) {
    const wallTarget = isLong ? market.resistance4h : market.support4h;
    if (wallTarget && wallTarget > 0) {
      const snappedWallPx = isLong ? wallTarget * 0.996 : wallTarget * 1.004;
      const wallDistPct = isLong
        ? (snappedWallPx - market.livePx) / market.livePx
        : (market.livePx - snappedWallPx) / market.livePx;
      if (wallDistPct >= slPct * 1.35 && wallDistPct < tpPct) {
        tpPct = wallDistPct;
      }
    }
  }

  const safeRisk = Math.max(0.1, Number.isFinite(riskUsd) ? riskUsd : 1);
  const rawNotional = safeRisk / slPct;
  const maxLevForPlan = Math.min(
    options?.leverageCap ?? 10,
    Math.max(2, market.maxLeverage || 10)
  );
  const cap = maxNotionalCap && maxNotionalCap >= 11 ? Math.min(10_000_000, maxNotionalCap) : 25_000;
  const levScaledCap =
    options?.leverageCap && maxNotionalCap
      ? Math.max(12, Math.min(cap, (cap / Math.min(market.maxLeverage || 10, 8)) * maxLevForPlan))
      : cap;
  const isCappedByBalance = Boolean(maxNotionalCap && rawNotional > levScaledCap * 1.03);
  const clampedNotional = Math.max(12, Math.min(levScaledCap, rawNotional));
  const rawSize = clampedNotional / market.livePx;
  const factor = 10 ** Math.max(0, market.szDecimals);
  const size = Math.max(1 / factor, Math.ceil(rawSize * factor - 1e-9) / factor);
  const notionalUsd = Number((size * market.livePx).toFixed(2));
  const entryPx = Number(formatHlPrice(market.livePx, market.pxDecimals));
  const slPx = Number(formatHlPrice(isLong ? entryPx * (1 - slPct) : entryPx * (1 + slPct), market.pxDecimals));
  const tpPx = Number(formatHlPrice(isLong ? entryPx * (1 + tpPct) : entryPx * (1 - tpPct), market.pxDecimals));
  // Quant v6.3.0: Wait until 1.15R (not 0.95R) before locking BE+ so winners aren't wicked out early
  const beTriggerPx = Number(
    formatHlPrice(isLong ? entryPx * (1 + slPct * 1.15) : entryPx * (1 - slPct * 1.15), market.pxDecimals)
  );
  const splitLimitPx = Number(
    formatHlPrice(isLong ? entryPx * (1 - slPct * 0.45) : entryPx * (1 + slPct * 0.45), market.pxDecimals)
  );

  const actualRisk = Number((Math.abs(entryPx - slPx) * size).toFixed(2));
  const actualReward = Number((Math.abs(tpPx - entryPx) * size).toFixed(2));
  const estFeeUsd = Number(((notionalUsd * feeBpsRoundTrip) / 10000).toFixed(3));
  const netRiskUsd = Number((actualRisk + estFeeUsd).toFixed(2));
  const netRewardUsd = Number(Math.max(0, actualReward - estFeeUsd).toFixed(2));
  const rr = actualRisk > 0 ? Number((actualReward / actualRisk).toFixed(2)) : targetR;
  const netRr = netRiskUsd > 0 ? Number((netRewardUsd / netRiskUsd).toFixed(2)) : rr;
  const leverage = maxLevForPlan;
  const marginUsd = Number((notionalUsd / leverage).toFixed(2));
  const maxRiskUsd = Number((levScaledCap * slPct).toFixed(2));

  // Whale Book-Depth Impact Guard: if notional > 10% of ±0.5% visible book depth -> auto 50/50 Split Limit+Market!
  const depthUsd = Math.max(50_000, market.bookDepthUsd || 250_000);
  const bookImpactPct = Number(((notionalUsd / depthUsd) * 100).toFixed(1));
  const useSplitExecution = Boolean(options?.forceSplit || bookImpactPct > 10);

  return {
    market: effectiveMarket,
    riskUsd: actualRisk,
    rewardUsd: actualReward,
    estFeeUsd,
    netRiskUsd,
    netRewardUsd,
    rr,
    netRr,
    marginUsd,
    leverage,
    notionalUsd,
    size,
    entryPx,
    slPx,
    tpPx,
    beTriggerPx,
    isCappedByBalance,
    maxRiskUsd,
    bookImpactPct,
    useSplitExecution,
    splitLimitPx,
  };
}

/**
 * Generates 8 live scientific trade variants on a SINGLE asset (e.g. BTC, ETH, XAU, NVDA)
 * across leverage tiers, R:R profiles, position sizes, 50/50 wall splits, and contrarian fades!
 */
export function buildAssetPlaybookVariants(
  market: MarketWallSnapshot,
  riskUsd: number,
  maxNotionalCap?: number,
  feeBpsRoundTrip = 0
): TradePlaybookVariant[] {
  const oppSide: "LONG" | "SHORT" = market.side === "LONG" ? "SHORT" : "LONG";
  const wallHint = market.side === "LONG" ? market.keyBidWall : market.keyAskWall;
  const oppWallHint = market.side === "LONG" ? market.keyAskWall : market.keyBidWall;

  return [
    {
      id: "flagship",
      badge: "Flagship",
      name: `5-Pillar ${market.side} (1.85R)`,
      horizon: "15–60m",
      thesis: `ATR-buffered stop behind ${wallHint} with 4H S/R TP snap · Score ${market.pillarScore ?? 0}.`,
      plan: buildScalpPlan(market, riskUsd, maxNotionalCap, { targetR: 1.85, feeBpsRoundTrip }),
    },
    {
      id: "micro",
      badge: "Micro-Scalp",
      name: `Fast Wall Bounce (1.4R)`,
      horizon: "3–15m",
      thesis: `Tight 0.70× ATR stop for higher win-rate quick scalps off ${wallHint}.`,
      plan: buildScalpPlan(market, riskUsd, maxNotionalCap, { targetR: 1.4, slMult: 0.7, feeBpsRoundTrip }),
    },
    {
      id: "split",
      badge: "50/50 Split",
      name: `4H S/R Limit + Mkt (2.2R)`,
      horizon: "1–12h",
      thesis: `50% immediate fill + 50% passive pullback limit anchored to 4H S/R (${market.support4h ? `$${market.support4h}` : wallHint}).`,
      plan: buildScalpPlan(market, riskUsd, maxNotionalCap, {
        targetR: 2.2,
        slMult: 1.25,
        forceSplit: true,
        anchorStructuralSr: true,
        feeBpsRoundTrip,
      }),
    },
    {
      id: "runner",
      badge: "Runner",
      name: `4H Structural Hold (3.0R)`,
      horizon: "4–48h",
      thesis: `4H pivot-anchored stop targeting structural mean-reversion (${market.ema4h20 ? `4H EMA20 $${market.ema4h20}` : "4H trend"}).`,
      plan: buildScalpPlan(market, riskUsd, maxNotionalCap, {
        targetR: 3.0,
        slMult: 1.4,
        anchorStructuralSr: true,
        feeBpsRoundTrip,
      }),
    },
    {
      id: "safe2x",
      badge: "Safe 2x",
      name: `Low-Leverage Swing (2.0R)`,
      horizon: "4–24h",
      thesis: `Capped 2× leverage anchored outside 4H support/resistance for wide breathing room.`,
      plan: buildScalpPlan(market, riskUsd, maxNotionalCap, {
        targetR: 2.0,
        slMult: 1.45,
        leverageCap: 2,
        anchorStructuralSr: true,
        feeBpsRoundTrip,
      }),
    },
    {
      id: "sniper",
      badge: "Sniper",
      name: `Tight-Stop Breakout (1.8R)`,
      horizon: "5–20m",
      thesis: `Tight 0.55× stop for high capital efficiency when ${market.symbol} breaks immediately.`,
      plan: buildScalpPlan(market, riskUsd, maxNotionalCap, {
        targetR: 1.8,
        slMult: 0.55,
        leverageCap: 10,
        feeBpsRoundTrip,
      }),
    },
    {
      id: "probe",
      badge: "Half-Probe",
      name: `0.5× Risk Scout (2.25R)`,
      horizon: "15–60m",
      thesis: `Half-size starter position to test ${market.symbol} orderflow before scaling in (RSI1h ${market.rsi1h ?? 50}).`,
      plan: buildScalpPlan(market, Math.max(0.25, riskUsd * 0.5), maxNotionalCap, {
        targetR: 2.25,
        feeBpsRoundTrip,
      }),
    },
    {
      id: "fade",
      badge: "Contrarian",
      name: `Fade ${oppSide} Wall (1.75R)`,
      horizon: "10–45m",
      thesis: `Counter-trend fade off opposing ${oppWallHint} (RSI1h ${market.rsi1h ?? 50}) for active scalpers.`,
      contrarian: true,
      plan: buildScalpPlan(market, Math.max(0.25, riskUsd * 0.65), maxNotionalCap, {
        targetR: 1.75,
        slMult: 0.85,
        sideOverride: oppSide,
        feeBpsRoundTrip,
      }),
    },
  ];
}

export async function fetchLiveWallSnapshots(): Promise<{
  updatedAt: string;
  engine?: string;
  macro?: MacroRegimeSnapshot;
  markets: MarketWallSnapshot[];
  mids: Record<string, number>;
}> {
  const serverRes = await fetch("/api/walls");
  if (!serverRes.ok) {
    throw new Error(`5-Pillar scanner HTTP ${serverRes.status}`);
  }
  const json = await serverRes.json();
  return {
    updatedAt: json.updatedAt || new Date().toISOString(),
    engine: json.engine || "5-Pillar Quant v5.0",
    macro: json.macro,
    markets: Array.isArray(json.markets) ? json.markets : [],
    mids: json.mids || {},
  };
}
