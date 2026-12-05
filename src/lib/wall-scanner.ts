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
  /** A+ / B are tradeable; WAIT = no clean setup; BLOCKED = regime filter says no. */
  grade?: "A+" | "B" | "WAIT" | "BLOCKED";
  tradeable?: boolean;
}

export interface ComputedScalpPlan {
  market: MarketWallSnapshot;
  riskUsd: number;
  rewardUsd: number;
  rr: number;
  leverage: number;
  notionalUsd: number;
  size: number;
  entryPx: number;
  slPx: number;
  tpPx: number;
  beTriggerPx: number;
}

export function formatHlPrice(px: number, pxDecimals: number): string {
  if (!Number.isFinite(px) || px <= 0) return "0";
  const sig = Number(px.toPrecision(5));
  return Number(sig.toFixed(pxDecimals)).toString();
}

/**
 * Scientific 5-Pillar ATR-Structural Scalp Plan:
 * Uses realized 15-minute ATR (1.2× ATR15 floored by asset-class minSlPct) so volatile crypto,
 * Gold (XAU), and US stocks (NVDA/TSLA) each get mathematically calibrated stops & 2.25R targets!
 */
export function buildScalpPlan(
  market: MarketWallSnapshot,
  riskUsd: number,
  maxNotionalCap?: number
): ComputedScalpPlan {
  const minSl =
    market.minSlPct ||
    (market.category === "metals" ? 0.0048 : market.category === "stocks" ? 0.0068 : 0.0078);
  const atrPct = market.atr15 && market.livePx > 0 ? (market.atr15 * 1.15) / market.livePx : minSl;
  const slPct = Math.max(minSl, Math.min(0.022, atrPct));
  const tpPct = slPct * 2.25; // Scientific 2.25R asymmetry (positive expectancy even at 36% win rate!)

  const rawNotional = riskUsd / slPct;
  const cap = maxNotionalCap && maxNotionalCap >= 11 ? Math.min(2500, maxNotionalCap) : 2500;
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
  const rr = actualRisk > 0 ? Number((actualReward / actualRisk).toFixed(2)) : 2.25;
  const leverage = Math.min(10, Math.max(3, market.maxLeverage || 10));

  return {
    market,
    riskUsd: actualRisk,
    rewardUsd: actualReward,
    rr,
    leverage,
    notionalUsd,
    size,
    entryPx,
    slPx,
    tpPx,
    beTriggerPx,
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
