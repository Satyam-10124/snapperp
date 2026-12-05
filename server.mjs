import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  closeSnap,
  createSnap,
  getLeague,
  getLeaderboard,
  getPublicSnap,
  getRecentGlobalSnaps,
  getOwnedSnap,
  getUserRow,
  getUserWithSnaps,
  lockSnapBe,
  markTokenIssued,
  resetUserPaper,
  updateUserProfile,
  upsertSession,
} from "./db.mjs";
import { createNonce, issueToken, readToken, userFromRequest, verifyWalletLogin } from "./auth.mjs";
import { clientIp, publicId, rateLimit, routeClass } from "./guard.mjs";
import { hlSettlement, lighterMarketState } from "./settle.mjs";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, "dist");
const PORT = Number(process.env.PORT || 8790);
const LIGHTER_REST = "https://mainnet.zklighter.elliot.ai";
const HL_INFO = process.env.HL_INFO_URL || "https://api.hyperliquid.xyz/info";
const KALSHI_BASE = "https://api.elections.kalshi.com/trade-api/v2";
const GAMMA_BASE = "https://gamma-api.polymarket.com";

// 18-Asset Multi-Class Universe: 10 Crypto + 2 Metals (Gold/Silver) + 6 Hot US Stocks (Nvidia, Tesla, etc.)
const WATCH_ASSETS = [
  // 🔥 Crypto Majors (Lighter 0% Fee + Hyperliquid L1 + Binance + Bybit + Coinbase Spot)
  { symbol: "BTC", category: "crypto", marketId: 1, hlCoin: "BTC", hlDex: null, bnSym: "BTCUSDT", cbSym: "BTC-USD", pxDec: 1, minSlPct: 0.0065 },
  { symbol: "ETH", category: "crypto", marketId: 0, hlCoin: "ETH", hlDex: null, bnSym: "ETHUSDT", cbSym: "ETH-USD", pxDec: 2, minSlPct: 0.0075 },
  { symbol: "SOL", category: "crypto", marketId: 2, hlCoin: "SOL", hlDex: null, bnSym: "SOLUSDT", cbSym: "SOL-USD", pxDec: 2, minSlPct: 0.0085 },
  { symbol: "HYPE", category: "crypto", marketId: 24, hlCoin: "HYPE", hlDex: null, bnSym: null, cbSym: "HYPE-USD", pxDec: 2, minSlPct: 0.0095 },
  { symbol: "ZEC", category: "crypto", marketId: 90, hlCoin: "ZEC", hlDex: null, bnSym: "ZECUSDT", cbSym: "ZEC-USD", pxDec: 2, minSlPct: 0.010 },
  { symbol: "XRP", category: "crypto", marketId: 7, hlCoin: "XRP", hlDex: null, bnSym: "XRPUSDT", cbSym: "XRP-USD", pxDec: 4, minSlPct: 0.0085 },
  { symbol: "SUI", category: "crypto", marketId: 16, hlCoin: "SUI", hlDex: null, bnSym: "SUIUSDT", cbSym: "SUI-USD", pxDec: 4, minSlPct: 0.0095 },
  { symbol: "AAVE", category: "crypto", marketId: 27, hlCoin: "AAVE", hlDex: null, bnSym: "AAVEUSDT", cbSym: "AAVE-USD", pxDec: 2, minSlPct: 0.009 },
  { symbol: "AVAX", category: "crypto", marketId: 9, hlCoin: "AVAX", hlDex: null, bnSym: "AVAXUSDT", cbSym: "AVAX-USD", pxDec: 2, minSlPct: 0.009 },
  { symbol: "DOGE", category: "crypto", marketId: 3, hlCoin: "DOGE", hlDex: null, bnSym: "DOGEUSDT", cbSym: "DOGE-USD", pxDec: 5, minSlPct: 0.0095 },

  // 🥇 Metals & Macro (Lighter 0% Fee + Hyperliquid HIP-3 xyz Candles & Books)
  { symbol: "XAU", category: "metals", marketId: 92, hlCoin: "xyz:GOLD", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0045 },
  { symbol: "XAG", category: "metals", marketId: 93, hlCoin: "xyz:SILVER", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 3, minSlPct: 0.0065 },

  // 📈 Hot US Stocks (Lighter 0% Fee + Hyperliquid HIP-3 xyz Candles & Books)
  { symbol: "NVDA", category: "stocks", marketId: 110, hlCoin: "xyz:NVDA", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0065 },
  { symbol: "TSLA", category: "stocks", marketId: 112, hlCoin: "xyz:TSLA", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.008 },
  { symbol: "PLTR", category: "stocks", marketId: 111, hlCoin: "xyz:PLTR", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0085 },
  { symbol: "COIN", category: "stocks", marketId: 109, hlCoin: "xyz:COIN", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0085 },
  { symbol: "MSTR", category: "stocks", marketId: 122, hlCoin: "xyz:MSTR", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0095 },
  { symbol: "AAPL", category: "stocks", marketId: 113, hlCoin: "xyz:AAPL", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0055 },
];

const ASSET_BY_SYMBOL = new Map(WATCH_ASSETS.map((a) => [a.symbol, a]));

const INTERVAL_MS = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function resolveLighterPython() {
  for (const c of [
    process.env.LIGHTER_PYTHON_BIN,
    "/root/lighter-venv/bin/python3",
    "/root/oracle-hl/lighter-venv/bin/python3",
    "python3",
  ]) {
    if (c && (c === "python3" || fs.existsSync(c))) return c;
  }
  return "python3";
}

async function getJson(url, opts = {}, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      ...opts,
      headers: { "User-Agent": "SnapPerp-5Pillar/5.0", Accept: "application/json", ...(opts.headers || {}) },
      signal: ctrl.signal,
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function hlPost(body) {
  return getJson(HL_INFO, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function calcRsi(closes, period = 14) {
  if (!closes || closes.length < period + 1) return 50;
  let g = 0;
  let l = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) g += d;
    else l -= d;
  }
  if (l === 0) return 100;
  const rs = g / period / (l / period);
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}

function calcAtr(candles, fallbackPx, fallbackPct = 0.008) {
  if (!Array.isArray(candles) || candles.length < 15) return fallbackPx * fallbackPct;
  let sum = 0;
  for (let i = candles.length - 14; i < candles.length; i++) {
    const h = Number(candles[i].h);
    const l = Number(candles[i].l);
    const pc = Number(candles[i - 1].c);
    sum += Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  }
  return sum / 14;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 65_536) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

// ─── PILLARS 1 & 2 CACHE: Macro Fear/Greed + Kalshi CFTC + Polymarket CLOB (60s TTL) ───
let macroCache = null;
let macroCacheAt = 0;

async function fetchMacroPillars() {
  if (macroCache && Date.now() - macroCacheAt < 60_000) return macroCache;

  const [fgRes, kBtc, pmGamma] = await Promise.all([
    getJson("https://api.alternative.me/fng/?limit=1", {}, 5000),
    getJson(`${KALSHI_BASE}/markets?series_ticker=KXBTCD&status=open&limit=15`, {}, 5000),
    getJson(`${GAMMA_BASE}/markets?active=true&closed=false&limit=30&order=volume24hr&ascending=false`, {}, 5000),
  ]);

  const fg = fgRes?.data?.[0];
  const fearGreed = fg
    ? { value: Number(fg.value), label: String(fg.value_classification || "Neutral") }
    : { value: 50, label: "Neutral" };

  const kalshiTop = (kBtc?.markets || [])
    .map((m) => {
      const bid = Number(m.yes_bid_dollars ?? (m.yes_bid ? m.yes_bid / 100 : 0)) || 0;
      const ask = Number(m.yes_ask_dollars ?? (m.yes_ask ? m.yes_ask / 100 : 0)) || 0;
      const mid = bid > 0 && ask > 0 ? (bid + ask) / 2 : Number(m.last_price_dollars || ask || bid || 0);
      const vol = Number(m.volume_24h_fp ?? m.volume_24h ?? 0) || 0;
      return { label: m.subtitle || m.title, prob: +(mid * 100).toFixed(1), vol };
    })
    .filter((x) => x.prob > 1 && x.prob < 99)
    .sort((a, b) => b.vol - a.vol)[0] || null;

  const macroRe = /(bitcoin|btc|fed|interest rate|fomc|ethereum|gold|nvidia|recession)/i;
  const pmTopRow = (Array.isArray(pmGamma) ? pmGamma : []).find((m) => macroRe.test(m.question || ""));
  let polymarketTop = null;
  if (pmTopRow) {
    try {
      const prices = JSON.parse(pmTopRow.outcomePrices || "[]");
      polymarketTop = {
        question: String(pmTopRow.question || "").slice(0, 65),
        yesProb: +(Number(prices[0] || 0) * 100).toFixed(1),
      };
    } catch {
      // ignore
    }
  }

  // US cash session (09:00–16:30 New York, DST-aware) = "US SHIELD": wider spreads, news-driven moves.
  const ny = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hour12: false, weekday: "short" })
    .formatToParts(new Date())
    .reduce((o, p) => ((o[p.type] = p.value), o), {});
  const nyMin = (Number(ny.hour) % 24) * 60 + Number(ny.minute);
  const weekday = !["Sat", "Sun"].includes(ny.weekday);
  const inUsShield = weekday && nyMin >= 9 * 60 && nyMin < 16 * 60 + 30;

  macroCache = {
    fearGreed,
    sessionRegime: inUsShield ? "US SHIELD" : "GOLDEN WINDOW",
    kalshiTop,
    polymarketTop,
    updatedAt: new Date().toISOString(),
  };
  macroCacheAt = Date.now();
  return macroCache;
}

// ─── LIGHTER L2 ORDERBOOKS CACHE (Staggered across all 18 assets to prevent rate-limiting) ───
let lighterCache = { updatedAt: "", bySymbol: {} };
let lighterCacheAt = 0;
let lighterInFlight = null;

async function fetchLighterBooks() {
  if (Date.now() - lighterCacheAt < 14_000 && Object.keys(lighterCache.bySymbol).length >= 12) {
    return lighterCache;
  }
  if (lighterInFlight) return lighterInFlight;

  lighterInFlight = (async () => {
    const bySymbol = { ...lighterCache.bySymbol };
    for (const { symbol, marketId, category } of WATCH_ASSETS) {
      try {
        const ob = await getJson(`${LIGHTER_REST}/api/v1/orderBookOrders?market_id=${marketId}&limit=40`, {}, 4500);
        if (ob?.bids?.length && ob?.asks?.length) {
          const mid = (Number(ob.bids[0].price) + Number(ob.asks[0].price)) / 2;
          const band = category === "crypto" ? 0.035 : 0.015;
          const bidUsd = ob.bids
            .filter((o) => Number(o.price) >= mid * (1 - band))
            .reduce((s, o) => s + Number(o.price || 0) * Number(o.remaining_base_amount || 0), 0);
          const askUsd = ob.asks
            .filter((o) => Number(o.price) <= mid * (1 + band))
            .reduce((s, o) => s + Number(o.price || 0) * Number(o.remaining_base_amount || 0), 0);
          const imbPct = bidUsd + askUsd > 0 ? ((bidUsd - askUsd) / (bidUsd + askUsd)) * 100 : 0;
          bySymbol[symbol] = { marketId, mid, bidUsd, askUsd, imbPct: Number(imbPct.toFixed(1)) };
        }
      } catch {
        // keep cached value
      }
      await sleep(55);
    }
    lighterCache = { updatedAt: new Date().toISOString(), bySymbol };
    lighterCacheAt = Date.now();
    return lighterCache;
  })().finally(() => {
    lighterInFlight = null;
  });

  return lighterInFlight;
}

// ─── CANDLE SNAPSHOT CACHE (Supports BOTH Native HL Crypto AND xyz:* Metals/Stocks!) ───
const candleCache = new Map();

async function fetchCandles(coin, interval) {
  const asset = ASSET_BY_SYMBOL.get(coin) || ASSET_BY_SYMBOL.get("BTC");
  const cleanInt = INTERVAL_MS[interval] ? interval : "5m";
  const key = `${asset.symbol}:${cleanInt}`;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < 8_000) return cached.data;

  const bars = 150;
  const endTime = Date.now();
  const startTime = endTime - INTERVAL_MS[cleanInt] * (bars + 6);

  const raw = await hlPost({
    type: "candleSnapshot",
    req: { coin: asset.hlCoin, interval: cleanInt, startTime, endTime },
  });
  const candles = (Array.isArray(raw) ? raw : []).slice(-bars).map((c) => ({
    t: Number(c.t || c.T || 0),
    o: Number(c.o),
    h: Number(c.h),
    l: Number(c.l),
    c: Number(c.c),
    v: Number(c.v || 0),
  }));

  const data = { coin: asset.symbol, interval: cleanInt, updatedAt: new Date().toISOString(), candles };
  candleCache.set(key, { at: Date.now(), data });
  return data;
}

// ─── PILLAR 4: Real-Time 15m Aggressive Taker CVD (Cached 12s) ───
const cvdCache = new Map();
async function fetchBinance15mCvd(bnSym) {
  if (!bnSym) return null;
  const c = cvdCache.get(bnSym);
  if (c && Date.now() - c.at < 12_000) return c.val;
  const rows = await getJson(
    `https://fapi.binance.com/fapi/v1/aggTrades?symbol=${bnSym}&startTime=${Date.now() - 15 * 60_000}&limit=500`,
    {},
    4500
  );
  if (!Array.isArray(rows) || !rows.length) return c?.val || null;
  let buy = 0;
  let sell = 0;
  for (const r of rows) {
    const usd = Number(r.p) * Number(r.q);
    if (!r.m) buy += usd;
    else sell += usd;
  }
  const tot = buy + sell;
  const val = {
    buyUsd: Math.round(buy),
    sellUsd: Math.round(sell),
    cvdUsd: Math.round(buy - sell),
    cvdPct: tot > 0 ? Number((((buy - sell) / tot) * 100).toFixed(1)) : 0,
  };
  cvdCache.set(bnSym, { at: Date.now(), val });
  return val;
}

// ─── PILLAR 5: 15m ATR + 1h RSI Structure Cache (Cached 45s per asset) ───
const structCache = new Map();
async function fetchAssetStructure(asset, markPx) {
  const c = structCache.get(asset.symbol);
  if (c && Date.now() - c.at < 45_000) return c.val;
  const now = Date.now();
  const [c1h, c15m] = await Promise.all([
    hlPost({ type: "candleSnapshot", req: { coin: asset.hlCoin, interval: "1h", startTime: now - 30 * 3600_000, endTime: now } }),
    hlPost({ type: "candleSnapshot", req: { coin: asset.hlCoin, interval: "15m", startTime: now - 8 * 3600_000, endTime: now } }),
  ]);
  const rsi1h = calcRsi((Array.isArray(c1h) ? c1h : []).map((x) => Number(x.c)));
  const rsi15m = calcRsi((Array.isArray(c15m) ? c15m : []).map((x) => Number(x.c)));
  const atr15 = calcAtr(c15m, markPx, asset.minSlPct);
  const atr15Pct = markPx > 0 ? Number(((atr15 / markPx) * 100).toFixed(3)) : asset.minSlPct * 100;
  const val = { rsi1h, rsi15m, atr15, atr15Pct };
  structCache.set(asset.symbol, { at: Date.now(), val });
  return val;
}

let lighterBooksMetaCache = null;
let lighterBooksMetaAt = 0;

async function getLighterMarketMeta(symbol) {
  if (!lighterBooksMetaCache || Date.now() - lighterBooksMetaAt > 60_000) {
    const j = await getJson(`${LIGHTER_REST}/api/v1/orderBooks`);
    if (j?.order_books) {
      lighterBooksMetaCache = j.order_books;
      lighterBooksMetaAt = Date.now();
    }
  }
  const mkt = (lighterBooksMetaCache || []).find(
    (b) => b.symbol === symbol && b.market_type === "perp" && b.status === "active"
  );
  if (!mkt) throw new Error(`${symbol}-PERP not active on Lighter`);
  return mkt;
}

/** Minimal env for the Lighter signer process: never pass server secrets (SESSION_SECRET etc.) to it. */
function pyBaseEnv() {
  const keep = ["PATH", "HOME", "LANG", "LC_ALL", "PYTHONPATH", "VIRTUAL_ENV", "SSL_CERT_FILE", "TZ"];
  const out = {};
  for (const k of keep) if (process.env[k]) out[k] = process.env[k];
  return out;
}

function validateLighterAuth(body) {
  const accIdx = Number(body.accountIndex);
  const keyIdx = Number(body.apiKeyIndex);
  const pk = String(body.apiPrivateKey || "").trim().replace(/^0x/i, "");
  if (!Number.isInteger(accIdx) || accIdx <= 0) throw new Error("Valid Lighter accountIndex required.");
  if (!Number.isInteger(keyIdx) || keyIdx < 3 || keyIdx > 254) {
    throw new Error("Only Trading-Only API keys (index 3–254) are allowed.");
  }
  if (!/^[a-fA-F0-9]{64,80}$/.test(pk)) throw new Error("Valid Lighter API private key hex required.");
  return { accIdx, keyIdx, pk };
}

// ─── ULTRA-FAST 2-SECOND ALL-18-ASSET LIVE MIDS CACHE (Crypto + XAU + XAG + US Stocks!) ───
let midsCache = { updatedAt: 0, mids: {} };
let midsInFlight = null;

async function refreshFastMids() {
  if (midsInFlight) return midsInFlight;
  midsInFlight = (async () => {
    const [nativeMids, xyzMeta] = await Promise.all([
      hlPost({ type: "allMids" }),
      hlPost({ type: "metaAndAssetCtxs", dex: "xyz" }),
    ]);
    const next = { ...midsCache.mids };
    if (nativeMids && typeof nativeMids === "object") {
      for (const a of WATCH_ASSETS) {
        if (!a.hlDex && nativeMids[a.hlCoin]) {
          const p = Number(nativeMids[a.hlCoin]);
          if (Number.isFinite(p) && p > 0) next[a.symbol] = p;
        }
      }
    }
    if (Array.isArray(xyzMeta) && xyzMeta.length === 2) {
      const uni = xyzMeta[0]?.universe || [];
      const ctxs = xyzMeta[1] || [];
      const xyzByCoin = new Map();
      uni.forEach((u, i) => {
        const px = Number(ctxs[i]?.midPx || ctxs[i]?.markPx || 0);
        if (px > 0) xyzByCoin.set(u.name, px);
      });
      for (const a of WATCH_ASSETS) {
        if (a.hlDex === "xyz" && xyzByCoin.has(a.hlCoin)) {
          next[a.symbol] = xyzByCoin.get(a.hlCoin);
        }
      }
    }
    midsCache = { updatedAt: Date.now(), mids: next };
    return midsCache;
  })().finally(() => {
    midsInFlight = null;
  });
  return midsInFlight;
}

// ─── UNIFIED 5-PILLAR INSTITUTIONAL ENGINE (/api/walls · Stale-While-Revalidate <5ms!) ───
let wallsCache = null;
let wallsCacheAt = 0;
let wallsInFlight = null;

async function fetchUnifiedWalls() {
  const age = Date.now() - wallsCacheAt;
  if (wallsCache && age < 10_000) return wallsCache;
  // Stale-While-Revalidate: return warm RAM snapshot in <5ms while refreshing silently in background!
  if (wallsCache && age < 90_000) {
    if (!wallsInFlight) void computeUnifiedWalls().catch(() => {});
    return wallsCache;
  }
  return computeUnifiedWalls();
}

async function computeUnifiedWalls() {
  if (wallsInFlight) return wallsInFlight;

  wallsInFlight = (async () => {
    const [hlNativeMeta, hlXyzMeta, ltData, macro] = await Promise.all([
      hlPost({ type: "metaAndAssetCtxs" }),
      hlPost({ type: "metaAndAssetCtxs", dex: "xyz" }),
      fetchLighterBooks(),
      fetchMacroPillars(),
    ]);

    const hlInfoByCoin = new Map();
    const mids = {};

    const ingestMeta = (metaRes, isXyz) => {
      const universe = metaRes?.[0]?.universe || [];
      const ctxs = metaRes?.[1] || [];
      universe.forEach((u, idx) => {
        const c = ctxs[idx];
        if (!c) return;
        const mid = Number(c.midPx || c.markPx || 0);
        const prev = Number(c.prevDayPx || mid || 1);
        if (mid > 0) mids[u.name] = mid;
        hlInfoByCoin.set(u.name, {
          // Hyperliquid HIP-3 xyz dex has dexIndex=1 -> exact on-chain assetId = 100000 + 1*10000 + idx
          idx: isXyz ? 110000 + idx : idx,
          onlyIsolated: Boolean(u.onlyIsolated || u.marginMode === "noCross"),
          szDecimals: Number(u.szDecimals ?? 2),
          maxLeverage: Number(u.maxLeverage ?? 10),
          midPx: mid,
          chg24hPct: prev > 0 ? ((mid - prev) / prev) * 100 : 0,
          fundingAnnPct: Number(c.funding || 0) * 8760 * 100,
          oiUsdM: (Number(c.openInterest || 0) * mid) / 1e6,
        });
      });
    };

    ingestMeta(hlNativeMeta, false);
    ingestMeta(hlXyzMeta, true);

    // Map canonical SnapPerp symbol -> midPx so frontend mids["XAU"], mids["NVDA"] work seamlessly!
    for (const asset of WATCH_ASSETS) {
      const info = hlInfoByCoin.get(asset.hlCoin);
      const ltMid = ltData.bySymbol[asset.symbol]?.mid;
      const px = info?.midPx || ltMid || 0;
      if (px > 0) mids[asset.symbol] = px;
    }

    const btcMeta = hlInfoByCoin.get("BTC");
    const btcCrash = (btcMeta?.chg24hPct ?? 0) <= -2.5;

    const rows = await Promise.all(
      WATCH_ASSETS.map(async (item) => {
        const hlMeta = hlInfoByCoin.get(item.hlCoin);
        const ltEntry = ltData.bySymbol[item.symbol];
        const livePx = hlMeta?.midPx || ltEntry?.mid || 0;
        if (livePx <= 0) return null;

        const [hlBook, bnDepth, bybOb, cbOb, cvd15m, struct] = await Promise.all([
          hlPost({ type: "l2Book", coin: item.hlCoin }),
          item.bnSym ? getJson(`https://fapi.binance.com/fapi/v1/depth?symbol=${item.bnSym}&limit=100`, {}, 4500) : null,
          item.bnSym
            ? getJson(`https://api.bybit.com/v5/market/orderbook?category=linear&symbol=${item.bnSym}&limit=50`, {}, 4500)
            : null,
          item.cbSym ? getJson(`https://api.exchange.coinbase.com/products/${item.cbSym}/book?level=2`, {}, 4500) : null,
          fetchBinance15mCvd(item.bnSym),
          fetchAssetStructure(item, livePx),
        ]);

        const band = item.category === "crypto" ? 0.035 : 0.015;
        const lo = livePx * (1 - band);
        const hi = livePx * (1 + band);
        const imbOf = (bids, asks) => {
          const b = bids.filter(([p]) => p >= lo && p <= livePx).reduce((s, [p, sz]) => s + p * sz, 0);
          const a = asks.filter(([p]) => p <= hi && p >= livePx).reduce((s, [p, sz]) => s + p * sz, 0);
          return b + a > 0 ? { b, a, imb: Number((((b - a) / (b + a)) * 100).toFixed(1)) } : null;
        };

        const hlV = hlBook?.levels
          ? imbOf(
              hlBook.levels[0].map((x) => [+x.px, +x.sz]),
              hlBook.levels[1].map((x) => [+x.px, +x.sz])
            )
          : null;
        const bnV = bnDepth?.bids && bnDepth?.asks
          ? imbOf(
              bnDepth.bids.map(([p, s]) => [+p, +s]),
              bnDepth.asks.map(([p, s]) => [+p, +s])
            )
          : null;
        const bybV = bybOb?.result?.b && bybOb?.result?.a
          ? imbOf(
              bybOb.result.b.map(([p, s]) => [+p, +s]),
              bybOb.result.a.map(([p, s]) => [+p, +s])
            )
          : null;
        const cbV = cbOb?.bids && cbOb?.asks
          ? imbOf(
              cbOb.bids.map(([p, s]) => [+p, +s]),
              cbOb.asks.map(([p, s]) => [+p, +s])
            )
          : null;
        const ltV = ltEntry ? { b: ltEntry.bidUsd, a: ltEntry.askUsd, imb: ltEntry.imbPct } : null;

        let totB = 0;
        let totA = 0;
        let activeVenues = 0;
        for (const v of [hlV, ltV, bnV, bybV, cbV]) {
          if (!v) continue;
          activeVenues++;
          totB += v.b;
          totA += v.a;
        }
        const netBookImb = totB + totA > 0 ? Number((((totB - totA) / (totB + totA)) * 100).toFixed(1)) : 0;

        const hlImbPct = hlV?.imb ?? 0;
        const bnImbPct = bnV?.imb ?? 0;
        const ltImbPct = ltV?.imb ?? 0;
        const bybImbPct = bybV?.imb ?? null;
        const cbImbPct = cbV?.imb ?? null;

        // Key bid / ask wall callouts
        let keyBidWall = `Book $${Math.round(totB / 1000)}k`;
        let keyAskWall = `Book $${Math.round(totA / 1000)}k`;
        if (bnDepth?.bids?.length && bnDepth?.asks?.length) {
          let maxB = { px: 0, usd: 0 };
          let maxA = { px: 0, usd: 0 };
          for (const [ps, ss] of bnDepth.bids) {
            const p = +ps;
            const v = p * +ss;
            if (p >= livePx * 0.992 && v > maxB.usd) maxB = { px: p, usd: v };
          }
          for (const [ps, ss] of bnDepth.asks) {
            const p = +ps;
            const v = p * +ss;
            if (p <= livePx * 1.008 && v > maxA.usd) maxA = { px: p, usd: v };
          }
          if (maxB.usd > 0) keyBidWall = `$${Math.round(maxB.usd / 1000)}k @ $${maxB.px.toFixed(item.pxDec)}`;
          if (maxA.usd > 0) keyAskWall = `$${Math.round(maxA.usd / 1000)}k @ $${maxA.px.toFixed(item.pxDec)}`;
        } else if (ltV) {
          keyBidWall = `LT $${Math.round(ltV.b / 1000)}k`;
          keyAskWall = `LT $${Math.round(ltV.a / 1000)}k`;
        }

        const fundingAnnPct = Number((hlMeta?.fundingAnnPct ?? 0).toFixed(1));
        const chg24hPct = Number((hlMeta?.chg24hPct ?? 0).toFixed(2));
        const cvd15mPct = cvd15m ? cvd15m.cvdPct : null;
        const takerBuy5mPct = cvd15m ? Number(((cvd15m.cvdPct + 100) / 2).toFixed(1)) : 50;

        // ─── EXACT 5-PILLAR INSTITUTIONAL COMPOSITE SCORE (-100 to +100) ───
        // Ported directly from ORACLE-HL scripts/five-pillar-desk.js!
        let score = 0;
        score += Math.max(-32, Math.min(32, netBookImb * 1.25));                  // Pillar 3: Multi-venue orderbook walls
        if (cbImbPct !== null) score += Math.max(-22, Math.min(22, cbImbPct * 0.45)); // Pillar 3: Coinbase US Spot divergence
        if (cvd15mPct !== null) score += Math.max(-22, Math.min(22, cvd15mPct * 0.65)); // Pillar 4: Real-time 15m Taker CVD
        if (struct.rsi1h <= 30) score += 14;                                       // Pillar 5: Oversold structure
        else if (struct.rsi1h >= 68) score -= 14;                                  // Pillar 5: Overbought structure
        if (fundingAnnPct <= -10) score += 12;                                     // Pillar 5: Negative funding short squeeze
        else if (fundingAnnPct >= 18 && netBookImb < 0) score -= 12;               // Pillar 5: Crowded longs flush
        // Pillar 1: Fear & Greed, contrarian and small (crypto only). Extreme fear leans long, extreme greed leans short.
        const fgv = Number(macro?.fearGreed?.value ?? 50);
        if (item.category === "crypto") {
          if (fgv <= 20) score += 6;
          else if (fgv >= 80) score -= 6;
        }
        // Pillar 2 (Kalshi / Polymarket) is shown as context only: those markets aren't directional per asset.
        const pillarScore = Number(Math.max(-100, Math.min(100, score)).toFixed(1));

        const side = pillarScore >= 0 ? "LONG" : "SHORT";
        const absScore = Math.abs(pillarScore);

        // Institutional Anti-Trap Regime Blockers (exact from five-pillar-desk.js)
        let verdict = "WAIT";
        let blocked = false;
        if (item.category === "crypto" && side === "LONG" && item.symbol !== "BTC" && btcCrash && absScore < 50) {
          verdict = "BLOCK: BTC Crash";
          blocked = true;
        } else if (side === "SHORT" && fundingAnnPct <= -10) {
          verdict = "BLOCK: Squeeze Risk";
          blocked = true;
        } else if (absScore >= 34) {
          verdict = `★ A+ ${side}`;
        } else if (absScore >= 18) {
          verdict = `WATCH ${side}`;
        }

        // Grades, not fake probabilities. "WAIT" means no trade: Ted sits on his paws.
        const grade = blocked ? "BLOCKED" : absScore >= 34 ? "A+" : absScore >= 18 ? "B" : "WAIT";
        const tradeable = grade === "A+" || grade === "B";
        const confidence = Math.min(97, Math.max(45, Math.round(48 + absScore * 0.55 - (blocked ? 18 : 0)))); // legacy field
        const vibeTag = blocked
          ? verdict
          : absScore >= 34
            ? `5P A+ ${pillarScore >= 0 ? "+" : ""}${Math.round(pillarScore)}`
            : side === "LONG"
              ? `Bid Wall ${netBookImb >= 0 ? "+" : ""}${Math.round(netBookImb)}%`
              : `Ask Wall ${Math.round(netBookImb)}%`;

        return {
          symbol: item.symbol,
          category: item.category,
          hlCoin: item.hlCoin,
          hlExecutable: (hlMeta?.idx ?? -1) >= 0,
          hlOnlyIsolated: Boolean(hlMeta?.onlyIsolated),
          lighterMarketId: item.marketId,
          hlAssetIndex: hlMeta?.idx ?? -1,
          szDecimals: hlMeta?.szDecimals ?? 2,
          maxLeverage: hlMeta?.maxLeverage ?? 10,
          pxDecimals: item.pxDec,
          minSlPct: item.minSlPct,
          livePx,
          chg24hPct,
          fundingAnnPct,
          oiUsdM: Number((hlMeta?.oiUsdM ?? 0).toFixed(1)),
          bnImbPct,
          hlImbPct,
          ltImbPct,
          bybImbPct,
          cbImbPct,
          cvd15mPct,
          cvd15mUsd: cvd15m?.cvdUsd ?? null,
          rsi1h: struct.rsi1h,
          rsi15m: struct.rsi15m,
          atr15: Number(struct.atr15.toPrecision(5)),
          atr15Pct: struct.atr15Pct,
          activeVenues,
          compositeWallPct: netBookImb,
          pillarScore,
          verdict,
          blocked,
          takerBuy5mPct,
          keyBidWall,
          keyAskWall,
          side,
          vibeTag,
          confidence,
          grade,
          tradeable,
        };
      })
    );

    // Rank cleanly: Non-blocked A+ 5-Pillar setups FIRST, then WATCH, then blocked/chop last!
    const markets = rows.filter(Boolean).sort((a, b) => {
      if (a.tradeable !== b.tradeable) return a.tradeable ? -1 : 1;
      if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
      return Math.abs(b.pillarScore) - Math.abs(a.pillarScore);
    });

    wallsCache = { updatedAt: new Date().toISOString(), engine: "5-Pillar Quant v5.3", scoreInputs: "walls · CVD · RSI · funding · fear&greed", contextOnly: "Kalshi · Polymarket · session", macro, markets, mids };
    wallsCacheAt = Date.now();
    return wallsCache;
  })().finally(() => {
    wallsInFlight = null;
  });

  return wallsInFlight;
}

// ─── Trust layer helpers ───
const maskSnap = (snap) => (snap ? { ...snap, userId: publicId(snap.userId) } : snap);
const httpError = (status, message) => Object.assign(new Error(message), { status });

async function serverMid(symbol) {
  if (Date.now() - midsCache.updatedAt > 4000 || !midsCache.mids[symbol]) await refreshFastMids();
  const px = Number(midsCache.mids[symbol] || 0);
  if (!(px > 0)) throw new Error("upstream 0: no mid");
  return px;
}

/** Settlement for a close request. The client may only hint the reason; prices and PnL come from the server. */
async function settleSnap(row, body) {
  const hinted = ["MANUAL", "TP_HIT", "SL_HIT", "BE_RATCHET"].includes(body.reason) ? body.reason : "MANUAL";

  if (row.mode === "PAPER") {
    const mid = await serverMid(row.symbol);
    const isLong = row.side === "LONG";
    const tol = 0.002; // TP/SL hits are honoured within 0.2% of the server mid (ticks between polls)
    let exitPx = mid;
    let reason = "MANUAL";
    const tpReached = isLong ? mid >= row.tp_px * (1 - tol) : mid <= row.tp_px * (1 + tol);
    const slReached = isLong ? mid <= row.sl_px * (1 + tol) : mid >= row.sl_px * (1 - tol);
    if (hinted === "TP_HIT" && tpReached) { exitPx = row.tp_px; reason = "TP_HIT"; }
    else if ((hinted === "SL_HIT" || hinted === "BE_RATCHET") && slReached) {
      exitPx = row.sl_px; reason = row.be_locked ? "BE_RATCHET" : "SL_HIT";
    }
    return { exitPx, reason, verified: true };
  }

  const owner = getUserRow(row.user_id);
  const addr = owner?.wallet_address;
  if (!addr) throw httpError(401, "Sign in with your wallet to settle real trades");

  if (row.venue === "lighter") {
    const st = await lighterMarketState(addr, row.symbol);
    if (st?.open) throw httpError(409, "Position is still open on Lighter");
    if (st && st.realizedPnl != null && row.lt_realized_open != null) {
      const net = Number((st.realizedPnl - Number(row.lt_realized_open)).toFixed(4));
      const exitHint = Number(body.exitPx) > 0 ? Number(body.exitPx) : row.entry_px;
      return { exitPx: exitHint, grossPnlUsd: net, feeUsd: 0, netPnlUsd: net, reason: net > 0 ? "TP_HIT" : "SL_HIT", verified: true };
    }
    // Lighter did not report realized PnL: settle at the server mid, and do NOT mark verified.
    const mid = await serverMid(row.symbol);
    return { exitPx: mid, reason: "MANUAL", verified: false };
  }

  // Hyperliquid: retry briefly while the fill indexer catches up.
  for (let i = 0; i < 3; i++) {
    const st = await hlSettlement(addr, row.symbol, Number(row.opened_at));
    if (st) {
      return {
        entryPx: st.entryPx,
        exitPx: st.exitPx,
        grossPnlUsd: st.grossPnlUsd,
        feeUsd: st.feeUsd,
        netPnlUsd: st.netPnlUsd,
        reason: st.grossPnlUsd > 0 ? "TP_HIT" : row.be_locked ? "BE_RATCHET" : "SL_HIT",
        verified: true,
      };
    }
    await new Promise((r) => setTimeout(r, 700));
  }
  throw httpError(409, "No closing fill on Hyperliquid yet. Close the position first.");
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

    if (url.pathname.startsWith("/api/") && req.method !== "OPTIONS") {
      const wait = rateLimit(clientIp(req), routeClass(req.method, url.pathname));
      if (wait > 0) {
        res.setHeader("Retry-After", String(wait));
        return sendJson(res, 429, { error: `Slow down, Ted needs a breather. Try again in ${wait}s.` });
      }
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (url.pathname === "/api/health") {
      return sendJson(res, 200, {
        ok: true,
        service: "snapperp",
        engine: "5-Pillar Quant v5.0",
        assets: WATCH_ASSETS.length,
        db: "sqlite-wal",
        ts: Date.now(),
      });
    }

    if (url.pathname === "/api/walls") {
      return sendJson(res, 200, await fetchUnifiedWalls());
    }

    if (url.pathname === "/api/mids") {
      if (Date.now() - midsCache.updatedAt > 2500) {
        if (Object.keys(midsCache.mids).length > 0) {
          void refreshFastMids().catch(() => {});
        } else {
          await refreshFastMids();
        }
      }
      return sendJson(res, 200, midsCache);
    }

    if (url.pathname === "/api/candles") {
      const coin = String(url.searchParams.get("coin") || "BTC").toUpperCase();
      const interval = String(url.searchParams.get("interval") || "5m");
      return sendJson(res, 200, await fetchCandles(coin, interval));
    }

    if (url.pathname === "/api/lighter-books") {
      return sendJson(res, 200, await fetchLighterBooks());
    }

    // ─── Auth: signed wallet login + session tokens ───
    if (url.pathname === "/api/auth/nonce" && req.method === "GET") {
      return sendJson(res, 200, createNonce(url.searchParams.get("address")));
    }

    if (url.pathname === "/api/auth/session" && req.method === "POST") {
      const body = await readJson(req);
      const tokenUid = userFromRequest(req);
      let walletAddress = null;
      let guestId = null;

      if (body.walletAddress && body.signature) {
        // Fresh wallet proof. Merges the caller's guest history only if their token proves they own it.
        walletAddress = await verifyWalletLogin(body.walletAddress, body.signature);
        if (tokenUid?.startsWith("guest:")) guestId = tokenUid.slice("guest:".length);
      } else if (tokenUid) {
        // Refresh: the token is the identity. A wallet session stays that wallet.
        const row = getUserRow(tokenUid);
        if (row) {
          const out = getUserWithSnaps(tokenUid);
          return sendJson(res, 200, { ...out, token: issueToken(tokenUid) });
        }
      } else if (body.guestId) {
        // New device or first visit. An existing guest that already got a token can't be claimed by id alone.
        const gid = String(body.guestId);
        const row = getUserRow(`guest:${gid}`);
        guestId = !row || !row.token_issued ? gid : `${gid.slice(0, 40)}_${Date.now().toString(36)}`;
      }

      const out = upsertSession({ walletAddress, guestId, referredBy: body.referredBy });
      markTokenIssued(out.user.id);
      return sendJson(res, 200, { ...out, token: issueToken(out.user.id) });
    }

    // Everything below that writes or reads private data needs a session token.
    const needsAuth =
      url.pathname.startsWith("/api/user") ||
      (url.pathname === "/api/snaps" && req.method === "POST") ||
      (url.pathname.startsWith("/api/snaps/") && req.method === "PATCH");
    const uid = needsAuth ? userFromRequest(req) : null;
    if (needsAuth && !uid) return sendJson(res, 401, { error: "Session expired, please reload" });

    if (url.pathname === "/api/user/profile" && req.method === "PATCH") {
      const body = await readJson(req);
      return sendJson(res, 200, updateUserProfile(uid, { handle: body.handle }));
    }

    if (url.pathname === "/api/user/reset-paper" && req.method === "POST") {
      return sendJson(res, 200, resetUserPaper(uid));
    }

    if (url.pathname === "/api/user/league") {
      return sendJson(res, 200, getLeague(uid, publicId));
    }

    if (url.pathname === "/api/user") {
      const data = getUserWithSnaps(uid);
      if (!data) return sendJson(res, 404, { error: "User not found" });
      return sendJson(res, 200, data);
    }

    if (url.pathname === "/api/snaps" && req.method === "POST") {
      const body = await readJson(req);
      const extra = {};
      if (body.mode === "LIVE") {
        const owner = getUserRow(uid);
        if (!owner?.wallet_address) throw new Error("Sign in with your wallet to record real trades");
        if (body.venue === "lighter") {
          // Snapshot realized PnL now, so the close can be verified from Lighter's own numbers.
          const st = await lighterMarketState(owner.wallet_address, String(body.symbol || "").toUpperCase()).catch(() => null);
          if (st?.realizedPnl != null) extra.ltRealizedOpen = st.realizedPnl;
        }
      }
      return sendJson(res, 200, createSnap(uid, body, extra));
    }

    if (url.pathname === "/api/snaps/recent") {
      const limit = Number(url.searchParams.get("limit") || 30);
      const mode = url.searchParams.get("mode");
      return sendJson(res, 200, { snaps: getRecentGlobalSnaps(limit, mode).map(maskSnap) });
    }

    if (url.pathname.startsWith("/api/snaps/") && req.method === "PATCH") {
      const snapId = decodeURIComponent(url.pathname.slice("/api/snaps/".length));
      const body = await readJson(req);
      if (body.action === "lock_be") return sendJson(res, 200, lockSnapBe(snapId, uid, body.slPx));
      if (body.action === "close") {
        const row = getOwnedSnap(snapId, uid);
        if (row.status === "CLOSED") return sendJson(res, 200, closeSnap(snapId, uid, {}));
        const tzMin = -Number(req.headers["x-tz-offset"] || 0); // JS getTimezoneOffset() is UTC−local
        return sendJson(res, 200, closeSnap(snapId, uid, await settleSnap(row, body), { tzMin }));
      }
      return sendJson(res, 400, { error: "Invalid snap action" });
    }

    if (url.pathname.startsWith("/api/snap/")) {
      const snapId = decodeURIComponent(url.pathname.slice("/api/snap/".length));
      const snap = getPublicSnap(snapId);
      if (!snap) return sendJson(res, 404, { error: "Snap receipt not found" });
      return sendJson(res, 200, { snap: maskSnap(snap) });
    }

    if (url.pathname === "/api/leaderboard") {
      const limit = Number(url.searchParams.get("limit") || 25);
      const mode = url.searchParams.get("mode");
      const board = getLeaderboard(limit, mode);
      board.traders = board.traders.map((t) => ({ ...t, id: publicId(t.id) }));
      return sendJson(res, 200, board);
    }

    // ─── Stateless Non-Custodial Lighter 0.00%-Fee Execution Relay (Supports Crypto + XAU + Stocks!) ───
    if (url.pathname === "/api/lighter/execute" && req.method === "POST") {
      const body = await readJson(req);
      const { accIdx, keyIdx, pk } = validateLighterAuth(body);
      const symbol = String(body.symbol || "").toUpperCase();
      const isShort = body.side === "SHORT";
      const lev = Math.min(10, Math.max(2, Math.round(Number(body.leverage || 5))));
      const slPx = Number(body.slPx || 0);
      const tpPx = Number(body.tpPx || 0);
      const mkt = await getLighterMarketMeta(symbol);
      const szScale = 10 ** Number(mkt.supported_size_decimals);
      const pxScale = 10 ** Number(mkt.supported_price_decimals);
      const szNum = Math.max(Number(mkt.min_base_amount || 0), Number(body.size || 0));
      const baseAmt = Math.round(szNum * szScale);

      const py = `
import asyncio, json, os, time
import lighter
from lighter.signer_client import CreateOrderTxReq
BASE_URL = "${LIGHTER_REST}"
acc_idx = int(os.environ["LT_ACC_IDX"])
key_idx = int(os.environ["LT_KEY_IDX"])
priv_key = os.environ["LT_API_PK"]
mkt_id = int(os.environ["LT_MKT_ID"])
lev = int(os.environ["LT_LEV"])
base_amt = int(os.environ["LT_BASE_AMT"])
is_short = os.environ["LT_IS_SHORT"] == "1"
sl_px = float(os.environ["LT_SL_PX"])
tp_px = float(os.environ["LT_TP_PX"])
px_scale = int(os.environ["LT_PX_SCALE"])
sz_scale = int(os.environ["LT_SZ_SCALE"])

async def main():
    client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
    try:
        await client.update_leverage(market_index=mkt_id, margin_mode=client.CROSS_MARGIN_MODE, leverage=lev, api_key_index=key_idx)
        coid = int(time.time() * 1000) % 1_900_000_000
        ideal_px = await client.get_best_price(mkt_id, is_short)
        _, resp_mkt, err_mkt = await client.create_market_order_limited_slippage(
            market_index=mkt_id, client_order_index=coid, base_amount=base_amt,
            max_slippage=0.0045, is_ask=is_short, reduce_only=False, ideal_price=ideal_px, api_key_index=key_idx
        )
        if err_mkt:
            print(json.dumps({"ok": False, "error": f"Lighter entry failed: {err_mkt}"}))
            return
        await asyncio.sleep(0.45)
        is_ask_close = 0 if is_short else 1
        orders = [
            CreateOrderTxReq(
                MarketIndex=mkt_id, ClientOrderIndex=0, BaseAmount=0,
                Price=round(sl_px * (1.006 if is_short else 0.994) * px_scale),
                IsAsk=is_ask_close, Type=client.ORDER_TYPE_STOP_LOSS,
                TimeInForce=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                ReduceOnly=1, TriggerPrice=round(sl_px * px_scale),
                OrderExpiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
            ),
            CreateOrderTxReq(
                MarketIndex=mkt_id, ClientOrderIndex=0, BaseAmount=0,
                Price=round(tp_px * (1.005 if is_short else 0.995) * px_scale),
                IsAsk=is_ask_close, Type=client.ORDER_TYPE_TAKE_PROFIT,
                TimeInForce=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                ReduceOnly=1, TriggerPrice=round(tp_px * px_scale),
                OrderExpiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
            ),
        ]
        _, resp_oco, err_oco = await client.create_grouped_orders(
            grouping_type=client.GROUPING_TYPE_ONE_CANCELS_THE_OTHER,
            orders=orders, api_key_index=key_idx
        )
        await asyncio.sleep(0.6)
        async with lighter.ApiClient(lighter.Configuration(host=BASE_URL)) as api:
            acc = (await lighter.AccountApi(api).account(by="index", value=str(acc_idx))).to_dict()["accounts"][0]
        pos = next((p for p in acc["positions"] if int(p["market_id"]) == mkt_id), None)
        print(json.dumps({
            "ok": True,
            "entryTx": getattr(resp_mkt, "tx_hash", ""),
            "ocoTx": getattr(resp_oco, "tx_hash", "") if not err_oco else "",
            "filledSz": abs(float(pos["position"])) if pos and abs(float(pos["position"])) > 0 else base_amt / sz_scale,
            "avgPx": float(pos["avg_entry_price"]) if pos and float(pos["avg_entry_price"]) > 0 else ideal_px / px_scale,
        }))
    finally:
        await client.close()

asyncio.run(main())
`;
      const { stdout } = await execFileAsync(resolveLighterPython(), ["-c", py], {
        timeout: 25_000,
        env: {
          ...pyBaseEnv(),
          LT_ACC_IDX: String(accIdx),
          LT_KEY_IDX: String(keyIdx),
          LT_API_PK: pk,
          LT_MKT_ID: String(mkt.market_id),
          LT_LEV: String(lev),
          LT_BASE_AMT: String(baseAmt),
          LT_IS_SHORT: isShort ? "1" : "0",
          LT_SL_PX: String(slPx),
          LT_TP_PX: String(tpPx),
          LT_PX_SCALE: String(pxScale),
          LT_SZ_SCALE: String(szScale),
        },
      });
      const parsed = JSON.parse(stdout.trim());
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    if (url.pathname === "/api/lighter/close" && req.method === "POST") {
      const body = await readJson(req);
      const { accIdx, keyIdx, pk } = validateLighterAuth(body);
      const symbol = String(body.symbol || "").toUpperCase();
      const isShort = body.side === "SHORT";
      const mkt = await getLighterMarketMeta(symbol);
      const szScale = 10 ** Number(mkt.supported_size_decimals);
      const pxScale = 10 ** Number(mkt.supported_price_decimals);
      const baseAmt = Math.round(Math.abs(Number(body.size || 0)) * szScale);

      const py = `
import asyncio, json, os, time
import lighter
BASE_URL = "${LIGHTER_REST}"
acc_idx = int(os.environ["LT_ACC_IDX"])
key_idx = int(os.environ["LT_KEY_IDX"])
priv_key = os.environ["LT_API_PK"]
mkt_id = int(os.environ["LT_MKT_ID"])
base_amt = int(os.environ["LT_BASE_AMT"])
is_ask_close = os.environ["LT_IS_SHORT"] != "1"
px_scale = int(os.environ["LT_PX_SCALE"])

async def main():
    client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
    try:
        try:
            await client.cancel_all_orders(time_in_force=client.CANCEL_ALL_TIF_IMMEDIATE, timestamp_ms=0, api_key_index=key_idx)
        except Exception:
            pass
        await asyncio.sleep(0.35)
        coid = int(time.time() * 1000) % 1_900_000_000
        ideal_px = await client.get_best_price(mkt_id, is_ask_close)
        _, resp_cls, err_cls = await client.create_market_order_limited_slippage(
            market_index=mkt_id, client_order_index=coid, base_amount=base_amt,
            max_slippage=0.006, is_ask=is_ask_close, reduce_only=True, ideal_price=ideal_px, api_key_index=key_idx
        )
        if err_cls:
            print(json.dumps({"ok": False, "error": f"Lighter close failed: {err_cls}"}))
            return
        print(json.dumps({"ok": True, "txHash": getattr(resp_cls, "tx_hash", ""), "exitPx": ideal_px / px_scale}))
    finally:
        await client.close()

asyncio.run(main())
`;
      const { stdout } = await execFileAsync(resolveLighterPython(), ["-c", py], {
        timeout: 25_000,
        env: {
          ...pyBaseEnv(),
          LT_ACC_IDX: String(accIdx),
          LT_KEY_IDX: String(keyIdx),
          LT_API_PK: pk,
          LT_MKT_ID: String(mkt.market_id),
          LT_BASE_AMT: String(baseAmt),
          LT_IS_SHORT: isShort ? "1" : "0",
          LT_PX_SCALE: String(pxScale),
        },
      });
      const parsed = JSON.parse(stdout.trim());
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    if (url.pathname === "/api/lighter/ratchet-be" && req.method === "POST") {
      const body = await readJson(req);
      const { accIdx, keyIdx, pk } = validateLighterAuth(body);
      const symbol = String(body.symbol || "").toUpperCase();
      const isShort = body.side === "SHORT";
      const slPx = Number(body.slPx || 0);
      const tpPx = Number(body.tpPx || 0);
      const mkt = await getLighterMarketMeta(symbol);
      const pxScale = 10 ** Number(mkt.supported_price_decimals);

      const py = `
import asyncio, json, os
import lighter
from lighter.signer_client import CreateOrderTxReq
BASE_URL = "${LIGHTER_REST}"
acc_idx = int(os.environ["LT_ACC_IDX"])
key_idx = int(os.environ["LT_KEY_IDX"])
priv_key = os.environ["LT_API_PK"]
mkt_id = int(os.environ["LT_MKT_ID"])
is_short = os.environ["LT_IS_SHORT"] == "1"
sl_px = float(os.environ["LT_SL_PX"])
tp_px = float(os.environ["LT_TP_PX"])
px_scale = int(os.environ["LT_PX_SCALE"])

async def main():
    client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
    try:
        await client.cancel_all_orders(time_in_force=client.CANCEL_ALL_TIF_IMMEDIATE, timestamp_ms=0, api_key_index=key_idx)
        await asyncio.sleep(0.4)
        is_ask_close = 0 if is_short else 1
        orders = [
            CreateOrderTxReq(
                MarketIndex=mkt_id, ClientOrderIndex=0, BaseAmount=0,
                Price=round(sl_px * (1.006 if is_short else 0.994) * px_scale),
                IsAsk=is_ask_close, Type=client.ORDER_TYPE_STOP_LOSS,
                TimeInForce=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                ReduceOnly=1, TriggerPrice=round(sl_px * px_scale),
                OrderExpiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
            ),
            CreateOrderTxReq(
                MarketIndex=mkt_id, ClientOrderIndex=0, BaseAmount=0,
                Price=round(tp_px * (1.005 if is_short else 0.995) * px_scale),
                IsAsk=is_ask_close, Type=client.ORDER_TYPE_TAKE_PROFIT,
                TimeInForce=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                ReduceOnly=1, TriggerPrice=round(tp_px * px_scale),
                OrderExpiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
            ),
        ]
        _, resp_oco, err_oco = await client.create_grouped_orders(
            grouping_type=client.GROUPING_TYPE_ONE_CANCELS_THE_OTHER,
            orders=orders, api_key_index=key_idx
        )
        if err_oco:
            print(json.dumps({"ok": False, "error": f"Ratchet OCO failed: {err_oco}"}))
            return
        print(json.dumps({"ok": True, "txHash": getattr(resp_oco, "tx_hash", "")}))
    finally:
        await client.close()

asyncio.run(main())
`;
      const { stdout } = await execFileAsync(resolveLighterPython(), ["-c", py], {
        timeout: 25_000,
        env: {
          ...pyBaseEnv(),
          LT_ACC_IDX: String(accIdx),
          LT_KEY_IDX: String(keyIdx),
          LT_API_PK: pk,
          LT_MKT_ID: String(mkt.market_id),
          LT_IS_SHORT: isShort ? "1" : "0",
          LT_SL_PX: String(slPx),
          LT_TP_PX: String(tpPx),
          LT_PX_SCALE: String(pxScale),
        },
      });
      const parsed = JSON.parse(stdout.trim());
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    // ─── Non-Custodial Lighter Account Reader ───
    if (url.pathname === "/api/lighter-account") {
      const addr = String(url.searchParams.get("address") || "").trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
        return sendJson(res, 400, { error: "Valid 0x address required" });
      }
      const j = await getJson(`${LIGHTER_REST}/api/v1/account?by=l1_address&value=${addr}`);
      const acc = j?.accounts?.[0];
      if (!acc) {
        return sendJson(res, 200, { found: false, accountIndex: null, collateral: 0, available: 0, positions: [] });
      }
      const positions = (acc.positions || [])
        .filter((p) => Math.abs(Number(p.position || 0)) > 0 || Number(p.open_order_count || 0) > 0)
        .map((p) => ({
          symbol: String(p.symbol),
          side: Number(p.sign || 1) === -1 ? "SHORT" : "LONG",
          size: Math.abs(Number(p.position || 0)),
          avgEntry: Number(p.avg_entry_price || 0),
          uPnL: Number(p.unrealized_pnl || 0),
          openOrders: Number(p.open_order_count || 0),
        }));
      return sendJson(res, 200, {
        found: true,
        accountIndex: Number(acc.index || 0),
        collateral: Number(acc.collateral || 0),
        available: Number(acc.available_balance || 0),
        positions,
      });
    }

    // ─── Live Relay Bridge Quote (Lighter L2 & Hyperliquid) ───
    if (url.pathname === "/api/relay-quote" && req.method === "POST") {
      const body = await readJson(req);
      const user = String(body.user || "");
      const destination = String(body.destination || "lighter");
      const originChainId = Number(body.originChainId || 8453);
      const amountUsd = Number(body.amountUsd || 0);
      if (!/^0x[a-fA-F0-9]{40}$/.test(user) || amountUsd < 2 || amountUsd > 100000) {
        return sendJson(res, 400, { error: "Enter a valid wallet address and deposit amount (>= $2 USDC)." });
      }

      const originUsdc =
        originChainId === 42161
          ? "0xaf88d065e77c8cC2239327C5EDb3A432268e5831"
          : "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
      const amountBaseUnits = String(Math.round(amountUsd * 1e6));

      let quotePayload;
      if (destination === "hyperliquid") {
        quotePayload = {
          user,
          recipient: user,
          originChainId,
          destinationChainId: 1337,
          originCurrency: originUsdc,
          destinationCurrency: "0x00000000000000000000000000000000",
          amount: amountBaseUnits,
          tradeType: "EXACT_INPUT",
        };
      } else {
        const ltAccRes = await getJson(`${LIGHTER_REST}/api/v1/account?by=l1_address&value=${user}`);
        const accIdx = ltAccRes?.accounts?.[0]?.index;
        if (accIdx == null) {
          return sendJson(res, 400, {
            error:
              "No Lighter L2 account found for this wallet yet. Click 'Open official Lighter app' once to activate your free L2 account, then bridge here for ~$0.02!",
          });
        }
        quotePayload = {
          user,
          recipient: String(accIdx),
          originChainId,
          destinationChainId: 3586256,
          originCurrency: originUsdc,
          destinationCurrency: "0",
          amount: amountBaseUnits,
          tradeType: "EXACT_INPUT",
        };
      }

      const relayRes = await fetch("https://api.relay.link/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quotePayload),
      });
      const relayJson = await relayRes.json().catch(() => ({}));
      return sendJson(res, relayRes.ok ? 200 : 400, relayJson);
    }

    // ─── Static SPA Delivery ───
    const safeRel = path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, "");
    let filePath = path.join(DIST_DIR, safeRel === "/" ? "index.html" : safeRel);
    if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, "index.html");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=31536000, immutable",
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    const msg = err?.message || "Server error";
    if (/fetch failed|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|aborted|upstream \d/i.test(msg)) {
      return sendJson(res, 503, { error: "Price feed busy, nothing changed. Try again in a few seconds." });
    }
    if (err?.status) return sendJson(res, err.status, { error: msg });
    const status = /not found/i.test(msg)
      ? 404
      : /signature|login expired|session|sign in/i.test(msg)
        ? 401
        : /invalid|required|must be|up to 3|too large|only trading/i.test(msg)
          ? 400
          : 500;
    if (status === 500) console.error("[SnapPerp]", req.method, req.url?.split("?")[0], msg);
    sendJson(res, status, { error: status === 500 ? "Server error" : msg });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[SnapPerp] Live on http://0.0.0.0:${PORT} (5-Pillar Quant v5.1 · SWR Zero-Latency · 18 Assets · SQLite WAL)`);
  // Background pre-warm so EVERY phone & desktop request hits warm RAM cache in <5ms!
  void refreshFastMids().catch(() => {});
  void computeUnifiedWalls().catch(() => {});
  for (const sym of ["BTC", "HYPE", "XAU", "NVDA"]) {
    void fetchCandles(sym, "5m").catch(() => {});
  }
  setInterval(() => void refreshFastMids().catch(() => {}), 2500);
  setInterval(() => void computeUnifiedWalls().catch(() => {}), 10_000);
});
