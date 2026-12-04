export interface MarketWallSnapshot {
  symbol: string;
  hlAssetIndex: number;
  szDecimals: number;
  maxLeverage: number;
  pxDecimals: number;
  livePx: number;
  chg24hPct: number;
  fundingAnnPct: number;
  oiUsdM: number;
  bnImbPct: number;
  hlImbPct: number;
  ltImbPct: number;
  compositeWallPct: number;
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
  rr: number;
  leverage: number;
  notionalUsd: number;
  size: number;
  entryPx: number;
  slPx: number;
  tpPx: number;
  beTriggerPx: number;
}

const WATCH_COINS: Array<{ symbol: string; bnSym: string | null; pxDec: number }> = [
  { symbol: "BTC", bnSym: "BTCUSDT", pxDec: 1 },
  { symbol: "ETH", bnSym: "ETHUSDT", pxDec: 2 },
  { symbol: "SOL", bnSym: "SOLUSDT", pxDec: 2 },
  { symbol: "HYPE", bnSym: null, pxDec: 2 },
  { symbol: "ZEC", bnSym: "ZECUSDT", pxDec: 2 },
  { symbol: "SUI", bnSym: "SUIUSDT", pxDec: 4 },
  { symbol: "AAVE", bnSym: "AAVEUSDT", pxDec: 2 },
  { symbol: "AVAX", bnSym: "AVAXUSDT", pxDec: 2 },
];

export function formatHlPrice(px: number, pxDecimals: number): string {
  if (!Number.isFinite(px) || px <= 0) return "0";
  // Hyperliquid accepts up to 5 significant figures & <= (6 - szDecimals) decimals
  const sig = Number(px.toPrecision(5));
  return Number(sig.toFixed(pxDecimals)).toString();
}

export function buildScalpPlan(
  market: MarketWallSnapshot,
  riskUsd: number,
  maxNotionalCap?: number
): ComputedScalpPlan {
  const slPct = market.symbol === "BTC" ? 0.0068 : market.symbol === "ETH" ? 0.0074 : 0.0085;
  const tpPct = slPct * 2.05; // Strict 2.05R true-scalp asymmetry
  const rawNotional = riskUsd / slPct;
  const cap = maxNotionalCap && maxNotionalCap >= 11 ? Math.min(2500, maxNotionalCap) : 2500;
  const clampedNotional = Math.max(12, Math.min(cap, rawNotional));
  const rawSize = clampedNotional / market.livePx;
  const factor = 10 ** market.szDecimals;
  const size = Math.max(1 / factor, Math.ceil((rawSize * factor) - 1e-9) / factor);
  const notionalUsd = Number((size * market.livePx).toFixed(2));
  const entryPx = Number(formatHlPrice(market.livePx, market.pxDecimals));
  const isLong = market.side === "LONG";
  const slPx = Number(formatHlPrice(isLong ? entryPx * (1 - slPct) : entryPx * (1 + slPct), market.pxDecimals));
  const tpPx = Number(formatHlPrice(isLong ? entryPx * (1 + tpPct) : entryPx * (1 - tpPct), market.pxDecimals));
  const beTriggerPx = Number(
    formatHlPrice(isLong ? entryPx * (1 + slPct * 0.95) : entryPx * (1 - slPct * 0.95), market.pxDecimals)
  );
  const actualRisk = Number((Math.abs(entryPx - slPx) * size).toFixed(2));
  const actualReward = Number((Math.abs(tpPx - entryPx) * size).toFixed(2));
  const rr = actualRisk > 0 ? Number((actualReward / actualRisk).toFixed(2)) : 2.0;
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
  markets: MarketWallSnapshot[];
  mids: Record<string, number>;
}> {
  // Primary: fast unified server-side 3-DEX aggregator (zero CORS, zero Binance geo-blocks, all 8 Lighter books!)
  try {
    const serverRes = await fetch("/api/walls");
    if (serverRes.ok) {
      const json = await serverRes.json();
      if (Array.isArray(json?.markets) && json.markets.length > 0) {
        return json;
      }
    }
  } catch {
    // fallback to direct browser fetch when deployed as static site
  }

  const [hlMetaRes, ltBooksRes] = await Promise.all([
    fetch("https://api.hyperliquid.xyz/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetch("/api/lighter-books")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  const universe: Array<{ name: string; szDecimals: number; maxLeverage: number }> = hlMetaRes?.[0]?.universe || [];
  const ctxs: Array<{ midPx: string; prevDayPx: string; funding: string; openInterest: string }> = hlMetaRes?.[1] || [];
  const hlInfoByCoin = new Map<
    string,
    { idx: number; szDecimals: number; maxLeverage: number; midPx: number; chg24hPct: number; fundingAnnPct: number; oiUsdM: number }
  >();
  const mids: Record<string, number> = {};

  universe.forEach((u, idx) => {
    const c = ctxs[idx];
    if (!c) return;
    const mid = Number(c.midPx || 0);
    const prev = Number(c.prevDayPx || mid || 1);
    if (mid > 0) mids[u.name] = mid;
    hlInfoByCoin.set(u.name, {
      idx,
      szDecimals: Number(u.szDecimals ?? 2),
      maxLeverage: Number(u.maxLeverage ?? 10),
      midPx: mid,
      chg24hPct: prev > 0 ? ((mid - prev) / prev) * 100 : 0,
      fundingAnnPct: Number(c.funding || 0) * 8760 * 100,
      oiUsdM: (Number(c.openInterest || 0) * mid) / 1e6,
    });
  });

  const ltBySymbol: Record<string, { imbPct: number; bidUsd: number; askUsd: number }> = ltBooksRes?.bySymbol || {};

  const rows = await Promise.all(
    WATCH_COINS.map(async (item): Promise<MarketWallSnapshot | null> => {
      const hlMeta = hlInfoByCoin.get(item.symbol);
      if (!hlMeta || hlMeta.midPx <= 0) return null;

      const [hlBook, bnDepth, bnKl] = await Promise.all([
        fetch("https://api.hyperliquid.xyz/info", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "l2Book", coin: item.symbol }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        item.bnSym
          ? fetch(`https://fapi.binance.com/fapi/v1/depth?symbol=${item.bnSym}&limit=100`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        item.bnSym
          ? fetch(`https://fapi.binance.com/fapi/v1/klines?symbol=${item.bnSym}&interval=1m&limit=6`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      const hlBids = ((hlBook?.levels?.[0] || []) as Array<{ px: string; sz: string }>)
        .slice(0, 20)
        .reduce((s, o) => s + Number(o.px) * Number(o.sz), 0);
      const hlAsks = ((hlBook?.levels?.[1] || []) as Array<{ px: string; sz: string }>)
        .slice(0, 20)
        .reduce((s, o) => s + Number(o.px) * Number(o.sz), 0);
      const hlImbPct = hlBids + hlAsks > 0 ? ((hlBids - hlAsks) / (hlBids + hlAsks)) * 100 : 0;

      let bnImbPct = 0;
      let keyBidWall = `HL $${Math.round(hlBids / 1000)}k`;
      let keyAskWall = `HL $${Math.round(hlAsks / 1000)}k`;
      if (bnDepth?.bids?.length && bnDepth?.asks?.length) {
        const mid = (Number(bnDepth.bids[0][0]) + Number(bnDepth.asks[0][0])) / 2;
        let b05 = 0;
        let a05 = 0;
        let maxB = { px: 0, usd: 0 };
        let maxA = { px: 0, usd: 0 };
        for (const [ps, ss] of bnDepth.bids as [string, string][]) {
          const p = Number(ps);
          const v = p * Number(ss);
          if (p >= mid * 0.995) b05 += v;
          if (p >= mid * 0.992 && v > maxB.usd) maxB = { px: p, usd: v };
        }
        for (const [ps, ss] of bnDepth.asks as [string, string][]) {
          const p = Number(ps);
          const v = p * Number(ss);
          if (p <= mid * 1.005) a05 += v;
          if (p <= mid * 1.008 && v > maxA.usd) maxA = { px: p, usd: v };
        }
        bnImbPct = b05 + a05 > 0 ? ((b05 - a05) / (b05 + a05)) * 100 : 0;
        if (maxB.usd > 0) keyBidWall = `$${Math.round(maxB.usd / 1000)}k @ $${maxB.px.toFixed(item.pxDec)}`;
        if (maxA.usd > 0) keyAskWall = `$${Math.round(maxA.usd / 1000)}k @ $${maxA.px.toFixed(item.pxDec)}`;
      }

      let takerBuy5mPct = 50;
      if (Array.isArray(bnKl) && bnKl.length >= 2) {
        const slice = bnKl.slice(-5);
        const totV = slice.reduce((s: number, k: any) => s + Number(k[5] || 0), 0);
        const tbV = slice.reduce((s: number, k: any) => s + Number(k[9] || 0), 0);
        if (totV > 0) takerBuy5mPct = (tbV / totV) * 100;
      }

      const ltImbPct = ltBySymbol[item.symbol]?.imbPct ?? 0;
      const hasLt = item.symbol in ltBySymbol;
      const compositeWallPct = item.bnSym
        ? hasLt
          ? bnImbPct * 0.5 + hlImbPct * 0.3 + ltImbPct * 0.2
          : bnImbPct * 0.62 + hlImbPct * 0.38
        : hasLt
          ? hlImbPct * 0.65 + ltImbPct * 0.35
          : hlImbPct;

      // Anti-climax check: if funding/24h extreme & walls diverge, adjust confidence
      const side: "LONG" | "SHORT" = compositeWallPct >= 0 ? "LONG" : "SHORT";
      const absComp = Math.abs(compositeWallPct);
      const flowAligned = (side === "LONG" && takerBuy5mPct >= 52) || (side === "SHORT" && takerBuy5mPct <= 48);
      const confidence = Math.min(96, Math.round(52 + absComp * 0.55 + (flowAligned ? 10 : -4)));

      const vibeTag =
        side === "LONG"
          ? absComp >= 28
            ? `Bid Wall +${Math.round(compositeWallPct)}%`
            : takerBuy5mPct >= 58
              ? `Taker Rush ${Math.round(takerBuy5mPct)}%`
              : `Bid Shelf +${Math.round(compositeWallPct)}%`
          : absComp >= 28
            ? `Ask Ceiling ${Math.round(compositeWallPct)}%`
            : takerBuy5mPct <= 42
              ? `Sell Wave ${Math.round(100 - takerBuy5mPct)}%`
              : `Ask Lean ${Math.round(compositeWallPct)}%`;

      return {
        symbol: item.symbol,
        hlAssetIndex: hlMeta.idx,
        szDecimals: hlMeta.szDecimals,
        maxLeverage: hlMeta.maxLeverage,
        pxDecimals: item.pxDec,
        livePx: hlMeta.midPx,
        chg24hPct: Number(hlMeta.chg24hPct.toFixed(2)),
        fundingAnnPct: Number(hlMeta.fundingAnnPct.toFixed(1)),
        oiUsdM: Number(hlMeta.oiUsdM.toFixed(1)),
        bnImbPct: Number(bnImbPct.toFixed(1)),
        hlImbPct: Number(hlImbPct.toFixed(1)),
        ltImbPct: Number(ltImbPct.toFixed(1)),
        compositeWallPct: Number(compositeWallPct.toFixed(1)),
        takerBuy5mPct: Number(takerBuy5mPct.toFixed(1)),
        keyBidWall,
        keyAskWall,
        side,
        vibeTag,
        confidence,
      };
    })
  );

  const markets = rows
    .filter((x): x is MarketWallSnapshot => Boolean(x))
    .sort((a, b) => Math.abs(b.compositeWallPct) - Math.abs(a.compositeWallPct));

  return { updatedAt: new Date().toISOString(), markets, mids };
}
