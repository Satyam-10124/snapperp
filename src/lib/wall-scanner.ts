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
  bnImbPct: number;
  hlImbPct: number;
  ltImbPct: number;
  bybImbPct?: number | null;
  cbImbPct?: number | null;
  cvd15mPct?: number | null;
  cvd15mUsd?: number | null;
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
}

export interface RiskPresetChip {
  value: number;
  label: string;
  sublabel?: string;
}

export function formatHlPrice(px: number, pxDecimals: number): string {
  if (!Number.isFinite(px) || px <= 0) return "0";
  const sig = Number(px.toPrecision(5));
  return Number(sig.toFixed(pxDecimals)).toString();
}

export function computeAssetSlPct(market: MarketWallSnapshot): number {
  const minSl =
    market.minSlPct ||
    (market.category === "metals" ? 0.0048 : market.category === "stocks" ? 0.0068 : 0.0078);
  const atrPct = market.atr15 && market.livePx > 0 ? (market.atr15 * 1.15) / market.livePx : minSl;
  return Math.max(minSl, Math.min(0.022, atrPct));
}

/**
 * Generates 4 genuinely distinct, reachable risk chips tailored to the user's real buying power
 * so two buttons NEVER silently clamp to the exact same position size or R:R!
 */
export function buildSmartRiskPresets(
  market: MarketWallSnapshot,
  maxNotionalCap?: number
): RiskPresetChip[] {
  const slPct = computeAssetSlPct(market);
  const cap = maxNotionalCap && maxNotionalCap >= 11 ? Math.min(2500, maxNotionalCap) : 2500;
  const minRisk = Math.max(0.15, Number((12 * slPct).toFixed(2)));
  const maxRisk = Math.max(minRisk, Number((cap * slPct).toFixed(2)));

  // Large or Practice account: clean standard chips
  if (maxRisk >= 10) {
    return [1, 2, 5, 10].map((v) => ({ value: v, label: `$${v}` }));
  }

  // Tight buying power (e.g. $4 Lighter or $6.87 HL account): 4 real distinct steps up to MAX
  const span = Math.max(0.05, maxRisk - minRisk);
  const rawSteps = [
    minRisk,
    minRisk + span * 0.35,
    minRisk + span * 0.7,
    maxRisk,
  ];
  const pctLabels = ["MIN", "40%", "70%", "MAX"];
  const seen = new Set<number>();
  const chips: RiskPresetChip[] = [];

  for (let i = 0; i < rawSteps.length; i++) {
    const val = Number(rawSteps[i].toFixed(2));
    if (seen.has(val) && i < rawSteps.length - 1) continue;
    seen.add(val);
    chips.push({
      value: val,
      label: val >= 1 ? `$${val.toFixed(2).replace(/\.00$/, "")}` : `$${val.toFixed(2)}`,
      sublabel: pctLabels[i],
    });
  }
  return chips;
}

/**
 * Scientific 5-Pillar ATR-Structural Scalp Plan:
 * Uses realized 15-minute ATR (1.15× ATR15 floored by asset-class minSlPct) so volatile crypto,
 * Gold (XAU), and US stocks (NVDA/TSLA) each get mathematically calibrated stops, target R, and real fee-adjusted Net R:R!
 */
export function buildScalpPlan(
  market: MarketWallSnapshot,
  riskUsd: number,
  maxNotionalCap?: number,
  options?: { targetR?: number; feeBpsRoundTrip?: number }
): ComputedScalpPlan {
  const slPct = computeAssetSlPct(market);
  const targetR = Math.max(1.2, Math.min(4.0, options?.targetR ?? 2.25));
  const feeBpsRoundTrip = Math.max(0, options?.feeBpsRoundTrip ?? 0);
  const tpPct = slPct * targetR;

  const rawNotional = riskUsd / slPct;
  const cap = maxNotionalCap && maxNotionalCap >= 11 ? Math.min(2500, maxNotionalCap) : 2500;
  const isCappedByBalance = Boolean(maxNotionalCap && rawNotional > cap * 1.03);
  const clampedNotional = Math.max(12, Math.min(cap, rawNotional));
  const rawSize = clampedNotional / market.livePx;
  const factor = 10 ** Math.max(0, market.szDecimals);
  const size = Math.max(1 / factor, Math.ceil(rawSize * factor - 1e-9) / factor);
  const notionalUsd = Number((size * market.livePx).toFixed(2));
  const entryPx = Number(formatHlPrice(market.livePx, market.pxDecimals));
  const isLong = market.side === "LONG";
  const slPx = Number(formatHlPrice(isLong ? entryPx * (1 - slPct) : entryPx * (1 + slPct), market.pxDecimals));
  const tpPx = Number(formatHlPrice(isLong ? entryPx * (1 + tpPct) : entryPx * (1 - tpPct), market.pxDecimals));
  const beTriggerPx = Number(
    formatHlPrice(isLong ? entryPx * (1 + slPct * 0.9) : entryPx * (1 - slPct * 0.9), market.pxDecimals)
  );
  const actualRisk = Number((Math.abs(entryPx - slPx) * size).toFixed(2));
  const actualReward = Number((Math.abs(tpPx - entryPx) * size).toFixed(2));
  const estFeeUsd = Number(((notionalUsd * feeBpsRoundTrip) / 10000).toFixed(3));
  const netRiskUsd = Number((actualRisk + estFeeUsd).toFixed(2));
  const netRewardUsd = Number(Math.max(0, actualReward - estFeeUsd).toFixed(2));
  const rr = actualRisk > 0 ? Number((actualReward / actualRisk).toFixed(2)) : targetR;
  const netRr = netRiskUsd > 0 ? Number((netRewardUsd / netRiskUsd).toFixed(2)) : rr;
  const leverage = Math.min(10, Math.max(3, market.maxLeverage || 10));
  const marginUsd = Number((notionalUsd / leverage).toFixed(2));
  const maxRiskUsd = Number((cap * slPct).toFixed(2));

  return {
    market,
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
  };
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
