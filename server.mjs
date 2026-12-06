import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  claimBonusCode,
  closeSnap,
  createBonusCode,
  createKingCode,
  createSnap,
  getBonusClaimByWallet,
  getKingCredentialsByToken,
  getLeaderboard,
  getPublicSnap,
  getRecentGlobalSnaps,
  getUserWithSnaps,
  listBonusClaims,
  listBonusCodes,
  listKingCodes,
  lockSnapBe,
  markBonusClaimPaid,
  redeemKingCode,
  resetUserPaper,
  revokeKingCode,
  toggleBonusCode,
  updateUserProfile,
  upsertSession,
  verifyKingAdminKey,
} from "./db.mjs";
import { clientIp, publicId, rateLimit, routeClass } from "./guard.mjs";

const execFileAsync = promisify(execFile);

/** Minimal env for Lighter Python signer: never expose server secrets to subprocesses. */
function pyBaseEnv() {
  const keep = ["PATH", "HOME", "LANG", "LC_ALL", "PYTHONPATH", "VIRTUAL_ENV", "SSL_CERT_FILE", "TZ"];
  const out = {};
  for (const k of keep) if (process.env[k]) out[k] = process.env[k];
  return out;
}
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, "dist");
const PORT = Number(process.env.PORT || 8790);
const LIGHTER_REST = "https://mainnet.zklighter.elliot.ai";
const HL_INFO = "https://api.hyperliquid.xyz/info";
const KALSHI_BASE = "https://api.elections.kalshi.com/trade-api/v2";
const GAMMA_BASE = "https://gamma-api.polymarket.com";

// 45-Asset Live-Verified Multi-Class Universe (ALL 45 active on BOTH Lighter L2 0% Fee & Hyperliquid L1/HIP-3 -> 45 × 8 = 360 Swipable Variants!)
const WATCH_ASSETS = [
  // 30 Liquid Crypto Perps (Top 15 include Binance + Bybit + Coinbase Spot + 15m CVD)
  { symbol: "BTC", category: "crypto", marketId: 1, hlCoin: "BTC", hlDex: null, bnSym: "BTCUSDT", cbSym: "BTC-USD", pxDec: 1, minSlPct: 0.0065, topFlow: true },
  { symbol: "ETH", category: "crypto", marketId: 0, hlCoin: "ETH", hlDex: null, bnSym: "ETHUSDT", cbSym: "ETH-USD", pxDec: 2, minSlPct: 0.0075, topFlow: true },
  { symbol: "SOL", category: "crypto", marketId: 2, hlCoin: "SOL", hlDex: null, bnSym: "SOLUSDT", cbSym: "SOL-USD", pxDec: 3, minSlPct: 0.0085, topFlow: true },
  { symbol: "HYPE", category: "crypto", marketId: 24, hlCoin: "HYPE", hlDex: null, bnSym: null, cbSym: "HYPE-USD", pxDec: 4, minSlPct: 0.0095, topFlow: true },
  { symbol: "XRP", category: "crypto", marketId: 7, hlCoin: "XRP", hlDex: null, bnSym: "XRPUSDT", cbSym: "XRP-USD", pxDec: 5, minSlPct: 0.0085, topFlow: true },
  { symbol: "SUI", category: "crypto", marketId: 16, hlCoin: "SUI", hlDex: null, bnSym: "SUIUSDT", cbSym: "SUI-USD", pxDec: 5, minSlPct: 0.0095, topFlow: true },
  { symbol: "DOGE", category: "crypto", marketId: 3, hlCoin: "DOGE", hlDex: null, bnSym: "DOGEUSDT", cbSym: "DOGE-USD", pxDec: 5, minSlPct: 0.0095, topFlow: true },
  { symbol: "AVAX", category: "crypto", marketId: 9, hlCoin: "AVAX", hlDex: null, bnSym: "AVAXUSDT", cbSym: "AVAX-USD", pxDec: 3, minSlPct: 0.009, topFlow: true },
  { symbol: "AAVE", category: "crypto", marketId: 27, hlCoin: "AAVE", hlDex: null, bnSym: "AAVEUSDT", cbSym: "AAVE-USD", pxDec: 3, minSlPct: 0.009, topFlow: true },
  { symbol: "ZEC", category: "crypto", marketId: 90, hlCoin: "ZEC", hlDex: null, bnSym: "ZECUSDT", cbSym: "ZEC-USD", pxDec: 3, minSlPct: 0.01, topFlow: true },
  { symbol: "LINK", category: "crypto", marketId: 8, hlCoin: "LINK", hlDex: null, bnSym: "LINKUSDT", cbSym: "LINK-USD", pxDec: 4, minSlPct: 0.009, topFlow: true },
  { symbol: "BNB", category: "crypto", marketId: 25, hlCoin: "BNB", hlDex: null, bnSym: "BNBUSDT", cbSym: null, pxDec: 2, minSlPct: 0.0075, topFlow: true },
  { symbol: "LTC", category: "crypto", marketId: 35, hlCoin: "LTC", hlDex: null, bnSym: "LTCUSDT", cbSym: "LTC-USD", pxDec: 3, minSlPct: 0.0085, topFlow: true },
  { symbol: "ADA", category: "crypto", marketId: 39, hlCoin: "ADA", hlDex: null, bnSym: "ADAUSDT", cbSym: "ADA-USD", pxDec: 5, minSlPct: 0.009, topFlow: true },
  { symbol: "NEAR", category: "crypto", marketId: 10, hlCoin: "NEAR", hlDex: null, bnSym: "NEARUSDT", cbSym: "NEAR-USD", pxDec: 4, minSlPct: 0.0095, topFlow: true },
  { symbol: "ARB", category: "crypto", marketId: 50, hlCoin: "ARB", hlDex: null, bnSym: null, cbSym: null, pxDec: 5, minSlPct: 0.0095, topFlow: false },
  { symbol: "OP", category: "crypto", marketId: 55, hlCoin: "OP", hlDex: null, bnSym: null, cbSym: null, pxDec: 5, minSlPct: 0.0095, topFlow: false },
  { symbol: "UNI", category: "crypto", marketId: 30, hlCoin: "UNI", hlDex: null, bnSym: null, cbSym: null, pxDec: 4, minSlPct: 0.009, topFlow: false },
  { symbol: "TAO", category: "crypto", marketId: 13, hlCoin: "TAO", hlDex: null, bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.011, topFlow: false },
  { symbol: "WIF", category: "crypto", marketId: 5, hlCoin: "WIF", hlDex: null, bnSym: null, cbSym: null, pxDec: 5, minSlPct: 0.011, topFlow: false },
  { symbol: "ENA", category: "crypto", marketId: 29, hlCoin: "ENA", hlDex: null, bnSym: null, cbSym: null, pxDec: 5, minSlPct: 0.0105, topFlow: false },
  { symbol: "PENDLE", category: "crypto", marketId: 37, hlCoin: "PENDLE", hlDex: null, bnSym: null, cbSym: null, pxDec: 4, minSlPct: 0.01, topFlow: false },
  { symbol: "ONDO", category: "crypto", marketId: 38, hlCoin: "ONDO", hlDex: null, bnSym: null, cbSym: null, pxDec: 5, minSlPct: 0.0095, topFlow: false },
  { symbol: "JUP", category: "crypto", marketId: 26, hlCoin: "JUP", hlDex: null, bnSym: null, cbSym: null, pxDec: 5, minSlPct: 0.01, topFlow: false },
  { symbol: "TIA", category: "crypto", marketId: 67, hlCoin: "TIA", hlDex: null, bnSym: null, cbSym: null, pxDec: 4, minSlPct: 0.0105, topFlow: false },
  { symbol: "DOT", category: "crypto", marketId: 11, hlCoin: "DOT", hlDex: null, bnSym: null, cbSym: null, pxDec: 4, minSlPct: 0.009, topFlow: false },
  { symbol: "APT", category: "crypto", marketId: 31, hlCoin: "APT", hlDex: null, bnSym: null, cbSym: null, pxDec: 4, minSlPct: 0.0095, topFlow: false },
  { symbol: "BCH", category: "crypto", marketId: 58, hlCoin: "BCH", hlDex: null, bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0085, topFlow: false },
  { symbol: "TRX", category: "crypto", marketId: 43, hlCoin: "TRX", hlDex: null, bnSym: null, cbSym: null, pxDec: 5, minSlPct: 0.007, topFlow: false },
  { symbol: "FARTCOIN", category: "crypto", marketId: 21, hlCoin: "FARTCOIN", hlDex: null, bnSym: null, cbSym: null, pxDec: 5, minSlPct: 0.012, topFlow: false },

  // 3 Metals & Commodities (Lighter 0% Fee + Hyperliquid HIP-3 xyz / PAXG)
  { symbol: "XAU", category: "metals", marketId: 92, hlCoin: "xyz:GOLD", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0045, topFlow: false },
  { symbol: "XAG", category: "metals", marketId: 93, hlCoin: "xyz:SILVER", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 3, minSlPct: 0.0065, topFlow: false },
  { symbol: "PAXG", category: "metals", marketId: 48, hlCoin: "PAXG", hlDex: null, bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0045, topFlow: false },

  // 12 24/7 US Equities (Lighter 0% Fee + Hyperliquid HIP-3 xyz)
  { symbol: "NVDA", category: "stocks", marketId: 110, hlCoin: "xyz:NVDA", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0065, topFlow: false },
  { symbol: "TSLA", category: "stocks", marketId: 112, hlCoin: "xyz:TSLA", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.008, topFlow: false },
  { symbol: "AAPL", category: "stocks", marketId: 113, hlCoin: "xyz:AAPL", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0055, topFlow: false },
  { symbol: "MSFT", category: "stocks", marketId: 115, hlCoin: "xyz:MSFT", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0055, topFlow: false },
  { symbol: "META", category: "stocks", marketId: 117, hlCoin: "xyz:META", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0065, topFlow: false },
  { symbol: "AMZN", category: "stocks", marketId: 114, hlCoin: "xyz:AMZN", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.006, topFlow: false },
  { symbol: "GOOGL", category: "stocks", marketId: 116, hlCoin: "xyz:GOOGL", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.006, topFlow: false },
  { symbol: "PLTR", category: "stocks", marketId: 111, hlCoin: "xyz:PLTR", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0085, topFlow: false },
  { symbol: "COIN", category: "stocks", marketId: 109, hlCoin: "xyz:COIN", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0085, topFlow: false },
  { symbol: "MSTR", category: "stocks", marketId: 122, hlCoin: "xyz:MSTR", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0095, topFlow: false },
  { symbol: "AMD", category: "stocks", marketId: 138, hlCoin: "xyz:AMD", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0075, topFlow: false },
  { symbol: "HOOD", category: "stocks", marketId: 108, hlCoin: "xyz:HOOD", hlDex: "xyz", bnSym: null, cbSym: null, pxDec: 2, minSlPct: 0.0085, topFlow: false },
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

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function getJson(url, opts = {}, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      ...opts,
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json", ...(opts.headers || {}) },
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

  // US cash session (09:00–16:30 America/New_York, DST-aware) = "US SHIELD"
  const ny = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
    weekday: "short",
  })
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

// ─── LIGHTER L2 ORDERBOOKS CACHE (Chunked across all 45 assets without rate-limiting) ───
let lighterCache = { updatedAt: "", bySymbol: {} };
let lighterCacheAt = 0;
let lighterInFlight = null;

async function fetchLighterBooks() {
  if (Date.now() - lighterCacheAt < 24_000 && Object.keys(lighterCache.bySymbol).length >= 30) {
    return lighterCache;
  }
  if (lighterInFlight) return lighterInFlight;

  lighterInFlight = (async () => {
    const bySymbol = { ...lighterCache.bySymbol };
    const chunkSize = 5;
    for (let i = 0; i < WATCH_ASSETS.length; i += chunkSize) {
      const batch = WATCH_ASSETS.slice(i, i + chunkSize);
      await Promise.all(
        batch.map(async ({ symbol, marketId, category }) => {
          try {
            const ob = await getJson(`${LIGHTER_REST}/api/v1/orderBookOrders?market_id=${marketId}&limit=35`, {}, 4500);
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
        })
      );
      await sleep(75);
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

function calcEma(closes, period) {
  if (!Array.isArray(closes) || closes.length === 0) return 0;
  const k = 2 / (period + 1);
  let ema = closes[0];
  for (let i = 1; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
  }
  return ema;
}

// ─── PILLAR 5: Multi-Timeframe 5m + 15m + 1h Structure Cache (Cached 60s per asset) ───
const structCache = new Map();
function find4hSupportResistance(arr4h, markPx) {
  const highs = [];
  const lows = [];
  for (let i = 2; i < arr4h.length - 2; i++) {
    const h = Number(arr4h[i].h);
    const l = Number(arr4h[i].l);
    if (
      h >= Number(arr4h[i - 1].h) &&
      h >= Number(arr4h[i - 2].h) &&
      h >= Number(arr4h[i + 1].h) &&
      h >= Number(arr4h[i + 2].h)
    ) {
      highs.push(h);
    }
    if (
      l <= Number(arr4h[i - 1].l) &&
      l <= Number(arr4h[i - 2].l) &&
      l <= Number(arr4h[i + 1].l) &&
      l <= Number(arr4h[i + 2].l)
    ) {
      lows.push(l);
    }
  }
  const last18 = arr4h.slice(-18);
  const last42 = arr4h.slice(-42);
  const hi72 = last18.length ? Math.max(...last18.map((c) => Number(c.h))) : markPx * 1.04;
  const lo72 = last18.length ? Math.min(...last18.map((c) => Number(c.l))) : markPx * 0.96;
  const hi7d = last42.length ? Math.max(...last42.map((c) => Number(c.h))) : hi72;
  const lo7d = last42.length ? Math.min(...last42.map((c) => Number(c.l))) : lo72;
  const supBelow = lows.filter((x) => x < markPx * 0.995).sort((a, b) => b - a);
  const resAbove = highs.filter((x) => x > markPx * 1.005).sort((a, b) => a - b);
  const support4h = supBelow[0] || lo72;
  const resistance4h = resAbove[0] || hi72;
  const pos7dPct = hi7d > lo7d ? Math.max(0, Math.min(100, ((markPx - lo7d) / (hi7d - lo7d)) * 100)) : 50;
  return {
    support4h,
    resistance4h,
    pos7dPct: Number(pos7dPct.toFixed(1)),
    distSupportPct: markPx > 0 ? Number((((markPx - support4h) / markPx) * 100).toFixed(2)) : 3,
    distResistancePct: markPx > 0 ? Number((((resistance4h - markPx) / markPx) * 100).toFixed(2)) : 3,
  };
}

async function fetchAssetStructure(asset, markPx) {
  const c = structCache.get(asset.symbol);
  if (c && Date.now() - c.at < 60_000) return c.val;
  const now = Date.now();
  const [c4h, c1h, c15m, c5m] = await Promise.all([
    hlPost({ type: "candleSnapshot", req: { coin: asset.hlCoin, interval: "4h", startTime: now - 12 * 86_400_000, endTime: now } }),
    hlPost({ type: "candleSnapshot", req: { coin: asset.hlCoin, interval: "1h", startTime: now - 30 * 3600_000, endTime: now } }),
    hlPost({ type: "candleSnapshot", req: { coin: asset.hlCoin, interval: "15m", startTime: now - 8 * 3600_000, endTime: now } }),
    hlPost({ type: "candleSnapshot", req: { coin: asset.hlCoin, interval: "5m", startTime: now - 2.5 * 3600_000, endTime: now } }),
  ]);
  const arr4h = Array.isArray(c4h) ? c4h : [];
  const arr1h = Array.isArray(c1h) ? c1h : [];
  const arr15 = Array.isArray(c15m) ? c15m : [];
  const arr5 = Array.isArray(c5m) ? c5m : [];
  const closes4h = arr4h.map((x) => Number(x.c)).filter((n) => n > 0);
  const closes1h = arr1h.map((x) => Number(x.c)).filter((n) => n > 0);
  const closes15 = arr15.map((x) => Number(x.c)).filter((n) => n > 0);
  const closes5 = arr5.map((x) => Number(x.c)).filter((n) => n > 0);

  const rsi4h = closes4h.length >= 15 ? calcRsi(closes4h) : 50;
  const ema4h20 = closes4h.length >= 5 ? calcEma(closes4h, 20) : markPx;
  const atr4h = calcAtr(arr4h, markPx, Math.max(0.018, asset.minSlPct * 2.5));
  const atr4hPct = markPx > 0 ? Number(((atr4h / markPx) * 100).toFixed(2)) : 2.5;
  const sr4h = find4hSupportResistance(arr4h, markPx);

  const rsi1h = calcRsi(closes1h);
  const rsi15m = calcRsi(closes15);
  const atr15 = calcAtr(arr15, markPx, asset.minSlPct);
  const atr15Pct = markPx > 0 ? Number(((atr15 / markPx) * 100).toFixed(3)) : asset.minSlPct * 100;

  // 1h EMA9 vs EMA21 Macro Structure Alignment (Stops fighting higher-timeframe waves!)
  const ema1hFast = calcEma(closes1h, 9);
  const ema1hSlow = calcEma(closes1h, 21);
  const ema1hDiffPct = ema1hSlow > 0 ? ((ema1hFast - ema1hSlow) / ema1hSlow) * 100 : 0;
  const trend1h = ema1hDiffPct > 0.25 ? "UP" : ema1hDiffPct < -0.25 ? "DOWN" : "FLAT";

  // 15m EMA9 vs EMA21 Trend & Reversal Tape Detection
  const ema9 = calcEma(closes15, 9);
  const ema21 = calcEma(closes15, 21);
  const emaDiffPct = ema21 > 0 ? ((ema9 - ema21) / ema21) * 100 : 0;
  const trend15m = emaDiffPct > 0.14 ? "UP" : emaDiffPct < -0.14 ? "DOWN" : "FLAT";

  // 5m EMA5 vs EMA13 Fast Scalp Momentum Detection
  const ema5mFast = calcEma(closes5, 5);
  const ema5mSlow = calcEma(closes5, 13);
  const ema5DiffPct = ema5mSlow > 0 ? ((ema5mFast - ema5mSlow) / ema5mSlow) * 100 : 0;
  const trend5m = ema5DiffPct > 0.09 ? "UP" : ema5DiffPct < -0.09 ? "DOWN" : "FLAT";

  // 15m Institutional Volume Surge Ratio (last completed/active bar vs 14-bar avg)
  const vols15 = arr15.slice(-15).map((x) => Number(x.v || 0)).filter((n) => n >= 0);
  const recentVol = vols15.length >= 2 ? Math.max(vols15[vols15.length - 1], vols15[vols15.length - 2]) : 0;
  const avgVol14 =
    vols15.length > 2
      ? vols15.slice(0, -1).reduce((a, b) => a + b, 0) / Math.max(1, vols15.length - 1)
      : 0;
  const volSurge = avgVol14 > 0 ? Number((recentVol / avgVol14).toFixed(2)) : 1.0;

  const last15 = arr15[arr15.length - 1];
  const prev15 = arr15[arr15.length - 2];
  const lastCandleBullish = last15 ? Number(last15.c) > Number(last15.o) : false;
  const waterfallDown =
    trend15m === "DOWN" &&
    Boolean(last15 && prev15 && Number(last15.l) <= Number(prev15.l) && Number(last15.c) <= Number(last15.o));

  // Fallback 24h change directly from 1h candles so 24h% & btcCrash never reset to 0.0%
  const ref24 = closes1h.length >= 25 ? closes1h[closes1h.length - 25] : closes1h[0] || 0;
  const chg24hFromCandles = ref24 > 0 && markPx > 0 ? ((markPx - ref24) / ref24) * 100 : 0;

  const val = {
    rsi4h,
    ema4h20: Number(ema4h20.toPrecision(5)),
    atr4hPct,
    support4h: Number(sr4h.support4h.toPrecision(5)),
    resistance4h: Number(sr4h.resistance4h.toPrecision(5)),
    pos7dPct: sr4h.pos7dPct,
    distSupportPct: sr4h.distSupportPct,
    distResistancePct: sr4h.distResistancePct,
    rsi1h,
    rsi15m,
    atr15,
    atr15Pct,
    trend1h,
    trend15m,
    trend5m,
    volSurge,
    emaDiffPct: Number(emaDiffPct.toFixed(2)),
    lastCandleBullish,
    waterfallDown,
    chg24hFromCandles: Number(chg24hFromCandles.toFixed(2)),
  };
  structCache.set(asset.symbol, { at: Date.now(), val });
  return val;
}

const LIGHTER_STATIC_META = {
  DOGE: { market_id: 3, supported_size_decimals: 0, supported_price_decimals: 6, min_base_amount: "65" },
  ADA: { market_id: 39, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "25.0" },
  WIF: { market_id: 5, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "30.0" },
  AVAX: { market_id: 9, supported_size_decimals: 2, supported_price_decimals: 4, min_base_amount: "0.70" },
  META: { market_id: 117, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0080" },
  ETH: { market_id: 0, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0020" },
  HYPE: { market_id: 24, supported_size_decimals: 2, supported_price_decimals: 4, min_base_amount: "0.07" },
  TSLA: { market_id: 112, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0150" },
  NEAR: { market_id: 10, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "2.0" },
  AMD: { market_id: 138, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0100" },
  PAXG: { market_id: 48, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0015" },
  COIN: { market_id: 109, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.030" },
  XAG: { market_id: 93, supported_size_decimals: 2, supported_price_decimals: 4, min_base_amount: "0.08" },
  HOOD: { market_id: 108, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.050" },
  TIA: { market_id: 67, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "15.0" },
  JUP: { market_id: 26, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "25.0" },
  ONDO: { market_id: 38, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "15.0" },
  AMZN: { market_id: 114, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.020" },
  GOOGL: { market_id: 116, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0150" },
  DOT: { market_id: 11, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "5.5" },
  ARB: { market_id: 50, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "35.0" },
  LTC: { market_id: 35, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.100" },
  BNB: { market_id: 25, supported_size_decimals: 2, supported_price_decimals: 4, min_base_amount: "0.01" },
  NVDA: { market_id: 110, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.025" },
  UNI: { market_id: 30, supported_size_decimals: 2, supported_price_decimals: 4, min_base_amount: "0.80" },
  TRX: { market_id: 43, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "15.0" },
  FARTCOIN: { market_id: 21, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "35.0" },
  ZEC: { market_id: 90, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.004" },
  PLTR: { market_id: 111, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.030" },
  TAO: { market_id: 13, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.025" },
  SOL: { market_id: 2, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.055" },
  SUI: { market_id: 16, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "7.5" },
  PENDLE: { market_id: 37, supported_size_decimals: 2, supported_price_decimals: 4, min_base_amount: "2.50" },
  APT: { market_id: 31, supported_size_decimals: 2, supported_price_decimals: 4, min_base_amount: "10.00" },
  AAVE: { market_id: 27, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.045" },
  AAPL: { market_id: 113, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.015" },
  MSFT: { market_id: 115, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0100" },
  LINK: { market_id: 8, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "0.5" },
  XAU: { market_id: 92, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0015" },
  BCH: { market_id: 58, supported_size_decimals: 3, supported_price_decimals: 3, min_base_amount: "0.025" },
  BTC: { market_id: 1, supported_size_decimals: 5, supported_price_decimals: 1, min_base_amount: "0.00007" },
  MSTR: { market_id: 122, supported_size_decimals: 4, supported_price_decimals: 2, min_base_amount: "0.0400" },
  OP: { market_id: 55, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "55.0" },
  XRP: { market_id: 7, supported_size_decimals: 0, supported_price_decimals: 6, min_base_amount: "4" },
  ENA: { market_id: 29, supported_size_decimals: 1, supported_price_decimals: 5, min_base_amount: "35.0" },
};

let lighterBooksMetaCache = null;
let lighterBooksMetaAt = 0;

async function getLighterMarketMeta(symbol) {
  const sym = String(symbol || "").toUpperCase();
  if (!lighterBooksMetaCache || Date.now() - lighterBooksMetaAt > 300_000) {
    const j = await getJson(`${LIGHTER_REST}/api/v1/orderBooks`);
    if (j?.order_books) {
      lighterBooksMetaCache = j.order_books;
      lighterBooksMetaAt = Date.now();
    }
  }
  const mkt = (lighterBooksMetaCache || []).find(
    (b) => b.symbol === sym && b.market_type === "perp" && b.status === "active"
  );
  if (mkt) return mkt;
  if (LIGHTER_STATIC_META[sym]) return LIGHTER_STATIC_META[sym];
  throw new Error(`${sym}-PERP not active on Lighter`);
}

async function resolveLiveRefPrice(symbol, hintPx) {
  const hinted = Number(hintPx || 0);
  if (Number.isFinite(hinted) && hinted > 0) return hinted;
  const sym = String(symbol || "").toUpperCase();
  const asset = WATCH_ASSETS.find((a) => a.symbol === sym);
  try {
    const mids = await hlPost(asset?.hlDex ? { type: "allMids", dex: asset.hlDex } : { type: "allMids" });
    const px = Number(mids?.[asset?.hlCoin || sym] || 0);
    if (px > 0) return px;
  } catch {
    // ignore
  }
  throw new Error(`Could not resolve live price for ${sym} — please refresh and retry.`);
}

/** Runs a Lighter Python signer snippet cleanly without EVER leaking raw Python code into API errors. */
async function runLighterPy(pyCode, extraEnv = {}, timeoutMs = 25_000) {
  try {
    const { stdout } = await execFileAsync(resolveLighterPython(), ["-c", pyCode], {
      timeout: timeoutMs,
      env: { ...pyBaseEnv(), ...extraEnv },
    });
    const lines = String(stdout || "").trim().split("\n").filter(Boolean);
    const last = lines[lines.length - 1] || "{}";
    return JSON.parse(last);
  } catch (err) {
    const rawStderr = String(err?.stderr || "");
    const rawStdout = String(err?.stdout || "").trim();
    // If Python printed a clean JSON error before exiting, return it
    if (rawStdout.startsWith("{")) {
      try {
        const parsed = JSON.parse(rawStdout.split("\n").pop());
        if (parsed?.error) return parsed;
      } catch {
        // ignore
      }
    }
    const cleanLine = rawStderr
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("File ") && !l.startsWith("^") && !l.startsWith("Traceback"))
      .pop();
    let friendly = cleanLine || "Lighter execution failed — check balance/API key and try again.";
    if (/405|captcha|CloudFront|<!DOCTYPE/i.test(rawStderr)) {
      friendly = "Lighter RPC temporarily rate-limited — please tap again in a few seconds.";
    } else if (/not enough margin|21739/i.test(rawStderr)) {
      friendly = "Not enough Lighter margin for this size — lower risk amount or add USDC.";
    } else if (friendly.length > 160) {
      friendly = `${friendly.slice(0, 157)}...`;
    }
    return { ok: false, error: friendly };
  }
}

// ─── PERSISTENT WARM LIGHTER PYTHON WORKER (v6.2.9 · Eliminates 2–3s cold-start lag!) ───
const LIGHTER_WORKER_SCRIPT = path.join(__dirname, "lighter-worker.py");
const lighterWorkerState = {
  proc: null,
  ready: false,
  buf: "",
  nextId: 1,
  pending: new Map(),
  respawnTimer: null,
};

function startLighterWorker() {
  if (lighterWorkerState.proc || !fs.existsSync(LIGHTER_WORKER_SCRIPT)) return;
  try {
    const proc = spawn(resolveLighterPython(), ["-u", LIGHTER_WORKER_SCRIPT], {
      env: pyBaseEnv(),
      stdio: ["pipe", "pipe", "pipe"],
    });
    lighterWorkerState.proc = proc;
    lighterWorkerState.ready = false;
    lighterWorkerState.buf = "";

    proc.stdout.on("data", (chunk) => {
      lighterWorkerState.buf += chunk.toString("utf8");
      let nl;
      while ((nl = lighterWorkerState.buf.indexOf("\n")) !== -1) {
        const line = lighterWorkerState.buf.slice(0, nl).trim();
        lighterWorkerState.buf = lighterWorkerState.buf.slice(nl + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.ready && !msg.id) {
            lighterWorkerState.ready = true;
            continue;
          }
          if (msg.id != null && lighterWorkerState.pending.has(msg.id)) {
            const p = lighterWorkerState.pending.get(msg.id);
            lighterWorkerState.pending.delete(msg.id);
            clearTimeout(p.timer);
            p.resolve(msg);
          }
        } catch {
          // ignore malformed stdout line
        }
      }
    });

    proc.stderr.on("data", () => {
      // keep stderr drained so pipe never blocks
    });

    const onDown = () => {
      lighterWorkerState.proc = null;
      lighterWorkerState.ready = false;
      for (const [id, p] of lighterWorkerState.pending.entries()) {
        clearTimeout(p.timer);
        lighterWorkerState.pending.delete(id);
        p.reject(new Error("Lighter worker restarted"));
      }
      if (!lighterWorkerState.respawnTimer) {
        lighterWorkerState.respawnTimer = setTimeout(() => {
          lighterWorkerState.respawnTimer = null;
          startLighterWorker();
        }, 1500);
      }
    };
    proc.on("exit", onDown);
    proc.on("error", onDown);
  } catch {
    lighterWorkerState.proc = null;
    lighterWorkerState.ready = false;
  }
}

function callLighterWorker(op, params, timeoutMs = 20_000) {
  return new Promise((resolve, reject) => {
    if (!lighterWorkerState.proc || !lighterWorkerState.ready || !lighterWorkerState.proc.stdin.writable) {
      return reject(new Error("Lighter worker not warm"));
    }
    const id = lighterWorkerState.nextId++;
    const timer = setTimeout(() => {
      lighterWorkerState.pending.delete(id);
      reject(new Error("Lighter worker timeout"));
    }, timeoutMs);
    lighterWorkerState.pending.set(id, { resolve, reject, timer });
    try {
      lighterWorkerState.proc.stdin.write(`${JSON.stringify({ id, op, params })}\n`);
    } catch (e) {
      clearTimeout(timer);
      lighterWorkerState.pending.delete(id);
      reject(e);
    }
  });
}

startLighterWorker();

const PROTECTED_MASTER_LIGHTER_ACCOUNTS = new Set([
  774561,
  ...String(process.env.KING_BLOCKED_ACCOUNTS || "")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0),
]);

function validateLighterAuth(body) {
  const accIdx = Number(body.accountIndex);
  const keyIdx = Number(body.apiKeyIndex);
  const pk = String(body.apiPrivateKey || "").trim().replace(/^0x/i, "");
  if (!Number.isInteger(accIdx) || accIdx <= 0) throw new Error("Valid Lighter accountIndex required.");
  if (PROTECTED_MASTER_LIGHTER_ACCOUNTS.has(accIdx)) {
    throw new Error("Protected master vault account cannot be traded through public SnapPerp API.");
  }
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
const lastHlInfoByCoin = new Map();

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

    const hlInfoByCoin = new Map(lastHlInfoByCoin);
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
        const entry = {
          // Hyperliquid HIP-3 xyz dex has dexIndex=1 -> exact on-chain assetId = 100000 + 1*10000 + idx
          idx: isXyz ? 110000 + idx : idx,
          onlyIsolated: Boolean(u.onlyIsolated || u.marginMode === "noCross"),
          szDecimals: Number(u.szDecimals ?? 2),
          maxLeverage: Number(u.maxLeverage ?? 10),
          midPx: mid,
          chg24hPct: prev > 0 ? ((mid - prev) / prev) * 100 : 0,
          fundingAnnPct: Number(c.funding || 0) * 8760 * 100,
          oiUsdM: (Number(c.openInterest || 0) * mid) / 1e6,
        };
        hlInfoByCoin.set(u.name, entry);
        lastHlInfoByCoin.set(u.name, entry);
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
    const btcStructCached = structCache.get("BTC")?.val;
    const btcChg24h =
      btcMeta && Math.abs(btcMeta.chg24hPct) > 0.01
        ? btcMeta.chg24hPct
        : btcStructCached?.chg24hFromCandles ?? 0;
    const btcCrash = btcChg24h <= -3.0;

    const rows = [];
    const chunkSize = 8;
    for (let i = 0; i < WATCH_ASSETS.length; i += chunkSize) {
      const batch = WATCH_ASSETS.slice(i, i + chunkSize);
      const batchRows = await Promise.all(
        batch.map(async (item) => {
          const hlMeta = hlInfoByCoin.get(item.hlCoin);
          const ltEntry = ltData.bySymbol[item.symbol];
          const livePx = hlMeta?.midPx || ltEntry?.mid || 0;
          if (livePx <= 0) return null;

          const [hlBook, bnDepth, bybOb, cbOb, cvd15m, struct] = await Promise.all([
            hlPost({ type: "l2Book", coin: item.hlCoin }),
            item.topFlow && item.bnSym
              ? getJson(`https://fapi.binance.com/fapi/v1/depth?symbol=${item.bnSym}&limit=100`, {}, 4500)
              : null,
            item.topFlow && item.bnSym
              ? getJson(`https://api.bybit.com/v5/market/orderbook?category=linear&symbol=${item.bnSym}&limit=50`, {}, 4500)
              : null,
            item.topFlow && item.cbSym
              ? getJson(`https://api.exchange.coinbase.com/products/${item.cbSym}/book?level=2`, {}, 4500)
              : null,
            item.topFlow && item.bnSym ? fetchBinance15mCvd(item.bnSym) : null,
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
          const rawChg = hlMeta?.chg24hPct ?? 0;
          const chg24hPct = Number(
            (Math.abs(rawChg) > 0.01 ? rawChg : struct.chg24hFromCandles || 0).toFixed(2)
          );
          const cvd15mPct = cvd15m ? cvd15m.cvdPct : null;
          const takerBuy5mPct = cvd15m ? Number(((cvd15m.cvdPct + 100) / 2).toFixed(1)) : 50;

          const depthLo = livePx * 0.995;
          const depthHi = livePx * 1.005;
          let bookDepthUsd = 0;
          if (hlBook?.levels) {
            for (const sideArr of hlBook.levels) {
              for (const x of sideArr) {
                const p = Number(x.px);
                if (p >= depthLo && p <= depthHi) bookDepthUsd += p * Number(x.sz);
              }
            }
          }
          if (ltV) bookDepthUsd += (ltV.b + ltV.a) * 0.45;
          if (bnDepth?.bids && bnDepth?.asks) {
            for (const [ps, ss] of bnDepth.bids) {
              const p = Number(ps);
              if (p >= depthLo && p <= livePx) bookDepthUsd += p * Number(ss);
            }
            for (const [ps, ss] of bnDepth.asks) {
              const p = Number(ps);
              if (p <= depthHi && p >= livePx) bookDepthUsd += p * Number(ss);
            }
          }
          bookDepthUsd = Math.max(50_000, Math.round(bookDepthUsd));

          // ─── QUANT v6.0 MULTI-TIMEFRAME 5-PILLAR SCORE (-100 to +100) ───
          let score = 0;
          score += Math.max(-30, Math.min(30, netBookImb * 1.15));
          if (cbImbPct !== null) score += Math.max(-18, Math.min(18, cbImbPct * 0.38));
          if (cvd15mPct !== null) score += Math.max(-26, Math.min(26, cvd15mPct * 0.72));

          if (struct.trend15m === "UP") score += 16;
          else if (struct.trend15m === "DOWN") score -= 16;

          if (struct.trend5m === "UP") score += 7;
          else if (struct.trend5m === "DOWN") score -= 7;

          // 1h Higher-Timeframe Confluence + Institutional Volume Surge Boost (Quant v6.1 Accuracy)
          if (struct.trend1h === "UP") score += 9;
          else if (struct.trend1h === "DOWN") score -= 9;

          const buyerTurned = (cvd15mPct !== null && cvd15mPct >= 8) || struct.lastCandleBullish;
          const sellerTurned = (cvd15mPct !== null && cvd15mPct <= -8) || !struct.lastCandleBullish;
          if (struct.volSurge >= 1.35) {
            if (buyerTurned && netBookImb > 8) score += 6;
            else if (sellerTurned && netBookImb < -8) score -= 6;
          }

          if (struct.rsi1h <= 28 && buyerTurned && !struct.waterfallDown) score += 12;
          else if (struct.rsi1h >= 70 && sellerTurned) score -= 12;

          // ─── QUANT v6.3.0 4H STRUCTURAL S/R & EXHAUSTION FILTER (Learned from Dec 5-6 Audit) ───
          // 1. Deep 4H oversold mean-reversion boost (prevents shorting bottoms & catches 4H bounces)
          if (struct.rsi4h <= 32 && struct.pos7dPct <= 26 && buyerTurned && !struct.waterfallDown) score += 14;
          else if (struct.rsi4h >= 68 && struct.pos7dPct >= 78 && sellerTurned) score -= 14;

          // 2. Structural S/R location edge: reward entries near 4H S1/R1, penalize buying into brick walls
          if (struct.distSupportPct <= 3.0 && buyerTurned) score += 8;
          if (struct.distResistancePct <= 3.0 && sellerTurned) score -= 8;
          if (score > 0 && struct.distResistancePct < 1.2) score -= 14; // buying directly into 4H resistance
          if (score < 0 && struct.distSupportPct < 1.2) score += 14; // shorting directly into 4H support

          if (fundingAnnPct <= -25 && buyerTurned) score += 14;
          else if (fundingAnnPct <= -12 && buyerTurned) score += 10;
          else if (fundingAnnPct >= 18 && netBookImb < 0) score -= 10;

          // Cross-venue dislocation check (Lighter mid vs HL mid)
          const ltMidPx = ltEntry?.mid || 0;
          const venueBasisBps =
            ltMidPx > 0 && livePx > 0 ? Number((((ltMidPx - livePx) / livePx) * 10000).toFixed(1)) : 0;

          const pillarScore = Number(Math.max(-100, Math.min(100, score)).toFixed(1));
          const side = pillarScore >= 0 ? "LONG" : "SHORT";
          const absScore = Math.abs(pillarScore);

          let verdict = "WAIT";
          let blocked = false;
          let isAPlus = false;
          let timeframeTag = "15m";
          const effectiveBtcCrash = btcCrash || (item.symbol === "BTC" && chg24hPct <= -3.0);
          const fast5mAligned =
            (side === "LONG" && struct.trend5m === "UP" && netBookImb >= 15) ||
            (side === "SHORT" && struct.trend5m === "DOWN" && netBookImb <= -15);
          const htfAligned =
            (side === "LONG" && struct.trend1h !== "DOWN") ||
            (side === "SHORT" && struct.trend1h !== "UP");

          // Exhaustion veto: never short into bottom 22% of 7d range / oversold crash (unless right at 4H R1)
          const shortExhausted =
            side === "SHORT" &&
            struct.distResistancePct > 2.2 &&
            (struct.pos7dPct <= 22 || (struct.rsi4h <= 33 && chg24hPct <= -8.0));
          const longStretched =
            side === "LONG" &&
            struct.distSupportPct > 2.5 &&
            struct.pos7dPct >= 86 &&
            struct.rsi4h >= 68 &&
            chg24hPct >= 10.0;

          if (side === "LONG" && struct.waterfallDown && !(cvd15mPct !== null && cvd15mPct >= 15)) {
            verdict = "BLOCK: Falling Knife";
            blocked = true;
          } else if (shortExhausted) {
            verdict = "BLOCK: Oversold Exhaustion";
            blocked = true;
          } else if (longStretched) {
            verdict = "BLOCK: Overbought Stretch";
            blocked = true;
          } else if (
            item.category === "crypto" &&
            side === "LONG" &&
            item.symbol !== "BTC" &&
            effectiveBtcCrash &&
            !(struct.trend15m === "UP" || (absScore >= 52 && buyerTurned) || (struct.rsi4h <= 34 && struct.pos7dPct <= 25 && buyerTurned))
          ) {
            verdict = "BLOCK: BTC Crash";
            blocked = true;
          } else if (side === "SHORT" && fundingAnnPct <= -15) {
            verdict = "BLOCK: Squeeze Risk";
            blocked = true;
          } else if (absScore >= (htfAligned ? 32 : 42)) {
            verdict = `A+ ${side}`;
            isAPlus = true;
            timeframeTag = "15m";
          } else if (absScore >= 24 && fast5mAligned) {
            verdict = `A+ 5m ${side}`;
            isAPlus = true;
            timeframeTag = "5m";
          } else if (absScore >= 16) {
            verdict = `WATCH ${side}`;
          }

          const confidence = Math.min(97, Math.max(45, Math.round(48 + absScore * 0.55 - (blocked ? 20 : 0))));
          const vibeTag = blocked
            ? verdict
            : isAPlus
              ? `${timeframeTag} A+ · ${pillarScore >= 0 ? "+" : ""}${Math.round(pillarScore)}`
              : side === "LONG"
                ? `Bid Wall ${netBookImb >= 0 ? "+" : ""}${Math.round(netBookImb)}%`
                : `Ask Wall ${Math.round(netBookImb)}%`;

          // Clear plain-English summary so any user immediately understands why this setup exists
          let thesis = "";
          if (blocked) {
            thesis = `Paused by risk shield (${verdict.replace("BLOCK: ", "")}). Wait for structure to clear or swipe next.`;
          } else if (isAPlus && timeframeTag === "15m") {
            thesis = `${side === "LONG" ? "Buyers" : "Sellers"} control ${activeVenues}-venue books (${netBookImb >= 0 ? "+" : ""}${Math.round(netBookImb)}%), 4H S/R $${struct.support4h}/$${struct.resistance4h}, 4H RSI ${struct.rsi4h}.`;
          } else if (isAPlus && timeframeTag === "5m") {
            thesis = `Fast 5m momentum aligns with ${side === "LONG" ? "bid" : "ask"} liquidity (${netBookImb >= 0 ? "+" : ""}${Math.round(netBookImb)}%) for a quick scalp.`;
          } else {
            thesis = `Developing ${side.toLowerCase()} book skew (${netBookImb >= 0 ? "+" : ""}${Math.round(netBookImb)}%) · 4H RSI ${struct.rsi4h} · 7d pos ${struct.pos7dPct}%.`;
          }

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
            lighterMidPx: ltMidPx || livePx,
            venueBasisBps,
            chg24hPct,
            fundingAnnPct,
            oiUsdM: Number((hlMeta?.oiUsdM ?? 0).toFixed(1)),
            bookDepthUsd,
            trend1h: struct.trend1h,
            trend15m: struct.trend15m,
            trend5m: struct.trend5m,
            volSurge: struct.volSurge,
            timeframeTag,
            isAPlus,
            thesis,
            bnImbPct,
            hlImbPct,
            ltImbPct,
            bybImbPct,
            cbImbPct,
            cvd15mPct,
            cvd15mUsd: cvd15m?.cvdUsd ?? null,
            rsi4h: struct.rsi4h,
            ema4h20: struct.ema4h20,
            atr4hPct: struct.atr4hPct,
            support4h: struct.support4h,
            resistance4h: struct.resistance4h,
            pos7dPct: struct.pos7dPct,
            distSupportPct: struct.distSupportPct,
            distResistancePct: struct.distResistancePct,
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
          };
        })
      );
      rows.push(...batchRows);
    }

    // Rank cleanly: Non-blocked A+ (15m then 5m) FIRST, then WATCH, then blocked last
    const markets = rows.filter(Boolean).sort((a, b) => {
      if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
      if (a.isAPlus !== b.isAPlus) return a.isAPlus ? -1 : 1;
      return Math.abs(b.pillarScore) - Math.abs(a.pillarScore);
    });

    wallsCache = { updatedAt: new Date().toISOString(), engine: "5-Pillar Quant v6.3.1", macro, markets, mids };
    wallsCacheAt = Date.now();
    return wallsCache;
  })().finally(() => {
    wallsInFlight = null;
  });

  return wallsInFlight;
}

// ─── SHARED LIGHTER EXECUTION ENGINE (Used by Non-Custodial /api/lighter/* AND /api/king/* Sponsored Vault) ───
async function fetchLighterAccountByIndex(accountIndex) {
  const j = await getJson(`${LIGHTER_REST}/api/v1/account?by=index&value=${accountIndex}`);
  const acc = j?.accounts?.[0];
  if (!acc) {
    return { found: false, accountIndex, collateral: 0, available: 0, positions: [] };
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
  return {
    found: true,
    accountIndex: Number(acc.index || accountIndex),
    collateral: Number(acc.collateral || 0),
    available: Number(acc.available_balance || 0),
    positions,
  };
}

async function runLighterExecute({ accIdx, keyIdx, pk, symbol, side, leverage, size, entryPx, slPx, tpPx, splitEntry, splitLimitPx }) {
  const isShort = side === "SHORT";
  const lev = Math.min(10, Math.max(2, Math.round(Number(leverage || 5))));
  const mkt = await getLighterMarketMeta(String(symbol || "").toUpperCase());
  const refPx = await resolveLiveRefPrice(symbol, entryPx);
  const szScale = 10 ** Number(mkt.supported_size_decimals);
  const pxScale = 10 ** Number(mkt.supported_price_decimals);
  const szNum = Math.max(Number(mkt.min_base_amount || 0), Number(size || 0));
  const baseAmt = Math.round(szNum * szScale);

  // Fast path: persistent warm Python worker (eliminates ~2.5s cold-start lag + resolves real Lighter fill px!)
  try {
    return await callLighterWorker("execute", {
      accIdx,
      keyIdx,
      pk,
      mktId: Number(mkt.market_id),
      lev,
      baseAmt,
      isShort,
      refPx,
      slPx: Number(slPx || 0),
      tpPx: Number(tpPx || 0),
      pxScale,
      szScale,
      splitEntry: Boolean(splitEntry),
      splitLimitPx: Number(splitLimitPx || 0),
    });
  } catch {
    // Fallback to cold-start helper only if warm worker is restarting
  }

  // Uses ONLY nextNonce + sendTx (never calls WAF-rate-limited orderBookOrders or AccountApi!)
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
ref_px = float(os.environ["LT_REF_PX"])
sl_px = float(os.environ["LT_SL_PX"])
tp_px = float(os.environ["LT_TP_PX"])
px_scale = int(os.environ["LT_PX_SCALE"])
sz_scale = int(os.environ["LT_SZ_SCALE"])
split_entry = os.environ["LT_SPLIT"] == "1"
split_lim_px = float(os.environ["LT_SPLIT_PX"])

async def main():
    client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
    try:
        try:
            await client.update_leverage(market_index=mkt_id, margin_mode=client.CROSS_MARGIN_MODE, leverage=lev, api_key_index=key_idx)
            await asyncio.sleep(0.25)
        except Exception:
            pass
        coid = int(time.time() * 1000) % 1_900_000_000
        mkt_amt = max(1, base_amt // 2) if split_entry and base_amt >= 2 else base_amt
        lim_amt = base_amt - mkt_amt if split_entry and base_amt >= 2 else 0
        ioc_px = round(ref_px * (0.992 if is_short else 1.008) * px_scale)

        _, resp_mkt, err_mkt = await client.create_order(
            market_index=mkt_id,
            client_order_index=coid,
            base_amount=mkt_amt,
            price=ioc_px,
            is_ask=is_short,
            order_type=client.ORDER_TYPE_MARKET,
            time_in_force=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
            reduce_only=False,
            trigger_price=0,
            order_expiry=0,
            api_key_index=key_idx,
        )
        if err_mkt:
            msg = str(err_mkt)
            if "not enough margin" in msg.lower() or "21739" in msg:
                msg = "Not enough Lighter margin for this size — lower risk amount or add USDC."
            print(json.dumps({"ok": False, "error": f"Lighter entry failed: {msg}"}))
            return
        limit_tx = ""
        if lim_amt > 0 and split_lim_px > 0:
            await asyncio.sleep(0.35)
            _, resp_lim, err_lim = await client.create_order(
                market_index=mkt_id, client_order_index=(coid + 17) % 1_900_000_000,
                base_amount=lim_amt, price=round(split_lim_px * px_scale), is_ask=is_short,
                order_type=client.ORDER_TYPE_LIMIT, time_in_force=client.ORDER_TIME_IN_FORCE_GOOD_TILL_TIME,
                reduce_only=False, trigger_price=0, order_expiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
                api_key_index=key_idx
            )
            if not err_lim:
                limit_tx = getattr(resp_lim, "tx_hash", "")
        oco_tx = ""
        if sl_px > 0 and tp_px > 0:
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
            if not err_oco:
                oco_tx = getattr(resp_oco, "tx_hash", "")
        print(json.dumps({
            "ok": True,
            "entryTx": getattr(resp_mkt, "tx_hash", ""),
            "limitTx": limit_tx,
            "ocoTx": oco_tx,
            "filledSz": mkt_amt / sz_scale,
            "avgPx": ref_px,
        }))
    finally:
        await client.close()

asyncio.run(main())
`;
  return runLighterPy(py, {
    LT_ACC_IDX: String(accIdx),
    LT_KEY_IDX: String(keyIdx),
    LT_API_PK: pk,
    LT_MKT_ID: String(mkt.market_id),
    LT_LEV: String(lev),
    LT_BASE_AMT: String(baseAmt),
    LT_IS_SHORT: isShort ? "1" : "0",
    LT_REF_PX: String(refPx),
    LT_SL_PX: String(Number(slPx || 0)),
    LT_TP_PX: String(Number(tpPx || 0)),
    LT_PX_SCALE: String(pxScale),
    LT_SZ_SCALE: String(szScale),
    LT_SPLIT: splitEntry ? "1" : "0",
    LT_SPLIT_PX: String(Number(splitLimitPx || 0)),
  });
}

async function runLighterClose({ accIdx, keyIdx, pk, symbol, side, size, markPx }) {
  const isShort = side === "SHORT";
  const mkt = await getLighterMarketMeta(String(symbol || "").toUpperCase());
  const refPx = await resolveLiveRefPrice(symbol, markPx);
  const szScale = 10 ** Number(mkt.supported_size_decimals);
  const pxScale = 10 ** Number(mkt.supported_price_decimals);
  const baseAmt = Math.round(Math.abs(Number(size || 0)) * szScale);

  // Fast path: persistent warm Python worker (~250ms close + real Lighter fill px + async OCO cleanup!)
  try {
    return await callLighterWorker("close", {
      accIdx,
      keyIdx,
      pk,
      mktId: Number(mkt.market_id),
      baseAmt,
      isShort,
      refPx,
      pxScale,
    });
  } catch {
    // Fallback to cold-start helper only if warm worker is restarting
  }

  const py = `
import asyncio, json, os, time, urllib.request
import lighter
BASE_URL = "${LIGHTER_REST}"
acc_idx = int(os.environ["LT_ACC_IDX"])
key_idx = int(os.environ["LT_KEY_IDX"])
priv_key = os.environ["LT_API_PK"]
mkt_id = int(os.environ["LT_MKT_ID"])
base_amt = int(os.environ["LT_BASE_AMT"])
is_ask_close = os.environ["LT_IS_SHORT"] != "1"
ref_px = float(os.environ["LT_REF_PX"])
px_scale = int(os.environ["LT_PX_SCALE"])

async def cancel_market_orders(client):
    auth, err = client.create_auth_token_with_expiry(api_key_index=key_idx)
    if err or not auth:
        return
    req = urllib.request.Request(
        f"{BASE_URL}/api/v1/accountActiveOrders?account_index={acc_idx}&market_id={mkt_id}",
        headers={"Authorization": auth, "User-Agent": "Mozilla/5.0"},
    )
    data = json.loads(urllib.request.urlopen(req, timeout=8).read().decode())
    for o in data.get("orders", []):
        oid = o.get("order_index")
        if oid is not None:
            try:
                await client.cancel_order(market_index=mkt_id, order_index=int(oid), api_key_index=key_idx)
                await asyncio.sleep(0.12)
            except Exception:
                pass

async def main():
    client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
    try:
        coid = int(time.time() * 1000) % 1_900_000_000
        ioc_px = round(ref_px * (0.990 if is_ask_close else 1.010) * px_scale)
        _, resp_cls, err_cls = await client.create_order(
            market_index=mkt_id,
            client_order_index=coid,
            base_amount=base_amt,
            price=ioc_px,
            is_ask=is_ask_close,
            order_type=client.ORDER_TYPE_MARKET,
            time_in_force=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
            reduce_only=True,
            trigger_price=0,
            order_expiry=0,
            api_key_index=key_idx,
        )
        if err_cls:
            print(json.dumps({"ok": False, "error": f"Lighter close failed: {err_cls}"}))
            return
        try:
            await cancel_market_orders(client)
        except Exception:
            pass
        print(json.dumps({"ok": True, "txHash": getattr(resp_cls, "tx_hash", ""), "exitPx": ref_px}))
    finally:
        await client.close()

asyncio.run(main())
`;
  return runLighterPy(py, {
    LT_ACC_IDX: String(accIdx),
    LT_KEY_IDX: String(keyIdx),
    LT_API_PK: pk,
    LT_MKT_ID: String(mkt.market_id),
    LT_BASE_AMT: String(baseAmt),
    LT_IS_SHORT: isShort ? "1" : "0",
    LT_REF_PX: String(refPx),
    LT_PX_SCALE: String(pxScale),
  });
}

async function runLighterRatchetBe({ accIdx, keyIdx, pk, symbol, side, slPx, tpPx }) {
  const isShort = side === "SHORT";
  const mkt = await getLighterMarketMeta(String(symbol || "").toUpperCase());
  const pxScale = 10 ** Number(mkt.supported_price_decimals);

  try {
    return await callLighterWorker("ratchet_be", {
      accIdx,
      keyIdx,
      pk,
      mktId: Number(mkt.market_id),
      isShort,
      slPx: Number(slPx),
      tpPx: Number(tpPx),
      pxScale,
    });
  } catch {
    // Fallback to cold-start helper only if warm worker is restarting
  }

  const py = `
import asyncio, json, os, urllib.request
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

async def cancel_market_reduce_orders(client):
    auth, err = client.create_auth_token_with_expiry(api_key_index=key_idx)
    if err or not auth:
        return
    req = urllib.request.Request(
        f"{BASE_URL}/api/v1/accountActiveOrders?account_index={acc_idx}&market_id={mkt_id}",
        headers={"Authorization": auth, "User-Agent": "Mozilla/5.0"},
    )
    data = json.loads(urllib.request.urlopen(req, timeout=8).read().decode())
    for o in data.get("orders", []):
        oid = o.get("order_index")
        if oid is not None and (o.get("reduce_only") or o.get("type") in ("stop-loss", "take-profit", "stop-loss-limit", "take-profit-limit")):
            try:
                await client.cancel_order(market_index=mkt_id, order_index=int(oid), api_key_index=key_idx)
                await asyncio.sleep(0.12)
            except Exception:
                pass

async def main():
    client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
    try:
        try:
            await cancel_market_reduce_orders(client)
        except Exception:
            pass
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
  return runLighterPy(py, {
    LT_ACC_IDX: String(accIdx),
    LT_KEY_IDX: String(keyIdx),
    LT_API_PK: pk,
    LT_MKT_ID: String(mkt.market_id),
    LT_IS_SHORT: isShort ? "1" : "0",
    LT_SL_PX: String(Number(slPx || 0)),
    LT_TP_PX: String(Number(tpPx || 0)),
    LT_PX_SCALE: String(pxScale),
  });
}

/**
 * Optional Auto-Disbursement from a dedicated Base Promo Vault (PROMO_VAULT_BASE_PK).
 * Strictly separate from any personal wallets! Sends USDC directly to the user's own wallet on Base
 * (or to their Lighter CCTP intent_address when auto-activating Lighter L2 custody).
 */
async function dispatchPromoBonusUsdc(userWallet, amountUsd) {
  const rawPk = String(process.env.PROMO_VAULT_BASE_PK || "").trim();
  if (!/^0x[a-fA-F0-9]{64}$/.test(rawPk)) {
    return { dispatched: false, reason: "Promo vault awaiting funding — queued for admin payout." };
  }
  try {
    const [{ createWalletClient, http: viemHttp, encodeFunctionData }, { privateKeyToAccount }, { base }] =
      await Promise.all([import("viem"), import("viem/accounts"), import("viem/chains")]);
    const account = privateKeyToAccount(rawPk);
    const rpcUrl = process.env.BASE_RPC_URL || "https://mainnet.base.org";
    const client = createWalletClient({ account, chain: base, transport: viemHttp(rpcUrl) });
    const baseUsdc = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    const amountUnits = BigInt(Math.round(Number(amountUsd) * 1e6));

    // Transfer directly to user's own custody wallet on Base (zero-trust, 100% user custody)
    const data = encodeFunctionData({
      abi: [
        {
          name: "transfer",
          type: "function",
          stateMutability: "nonpayable",
          inputs: [
            { name: "to", type: "address" },
            { name: "amount", type: "uint256" },
          ],
          outputs: [{ name: "", type: "bool" }],
        },
      ],
      functionName: "transfer",
      args: [userWallet, amountUnits],
    });

    const txHash = await client.sendTransaction({ to: baseUsdc, data, value: 0n });
    return { dispatched: true, txHash, destinationAddress: userWallet };
  } catch (err) {
    return { dispatched: false, reason: err?.shortMessage || err?.message || "Auto-payout unavailable; queued." };
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-King-Admin-Key, X-King-Session");

    if (url.pathname.startsWith("/api/") && req.method !== "OPTIONS") {
      const wait = rateLimit(clientIp(req), routeClass(req.method, url.pathname));
      if (wait > 0) {
        res.setHeader("Retry-After", String(wait));
        return sendJson(res, 429, { error: `Rate limit reached. Please retry in ${wait}s.` });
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
        engine: "5-Pillar Quant v6.3.1",
        lighterWorker: lighterWorkerState.ready ? "warm" : "cold",
        assets: WATCH_ASSETS.length,
        variants: WATCH_ASSETS.length * 8,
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

    // ─── SQLite User Management & Product Engine APIs ───
    if (url.pathname === "/api/auth/session" && req.method === "POST") {
      const body = await readJson(req);
      return sendJson(
        res,
        200,
        upsertSession({ walletAddress: body.walletAddress, guestId: body.guestId, referredBy: body.referredBy })
      );
    }

    if (url.pathname === "/api/user/profile" && req.method === "PATCH") {
      const body = await readJson(req);
      return sendJson(res, 200, updateUserProfile(String(body.userId || ""), { handle: body.handle }));
    }

    if (url.pathname === "/api/user/reset-paper" && req.method === "POST") {
      const body = await readJson(req);
      return sendJson(res, 200, resetUserPaper(String(body.userId || "")));
    }

    if (url.pathname === "/api/user") {
      const userId = String(url.searchParams.get("id") || "");
      const data = getUserWithSnaps(userId);
      if (!data) return sendJson(res, 404, { error: "User not found" });
      return sendJson(res, 200, data);
    }

    if (url.pathname === "/api/snaps" && req.method === "POST") {
      const body = await readJson(req);
      return sendJson(res, 200, createSnap(String(body.userId || ""), body));
    }

    if (url.pathname === "/api/snaps/recent") {
      const limit = Number(url.searchParams.get("limit") || 30);
      const mode = url.searchParams.get("mode");
      return sendJson(res, 200, { snaps: getRecentGlobalSnaps(limit, mode) });
    }

    if (url.pathname.startsWith("/api/snaps/") && req.method === "PATCH") {
      const snapId = decodeURIComponent(url.pathname.slice("/api/snaps/".length));
      const body = await readJson(req);
      if (body.action === "lock_be") return sendJson(res, 200, lockSnapBe(snapId, body.slPx));
      if (body.action === "close") {
        return sendJson(
          res,
          200,
          closeSnap(snapId, {
            exitPx: body.exitPx,
            entryPxOverride: body.entryPxOverride ?? null,
            reason: body.reason || "MANUAL",
            pnlUsdOverride: body.pnlUsdOverride ?? null,
            grossPnlUsd: body.grossPnlUsd ?? null,
            feeUsd: body.feeUsd ?? 0,
          })
        );
      }
      return sendJson(res, 400, { error: "Invalid snap action" });
    }

    if (url.pathname.startsWith("/api/snap/")) {
      const snapId = decodeURIComponent(url.pathname.slice("/api/snap/".length));
      const snap = getPublicSnap(snapId);
      if (!snap) return sendJson(res, 404, { error: "Snap receipt not found" });
      return sendJson(res, 200, { snap });
    }

    if (url.pathname === "/api/leaderboard") {
      const limit = Number(url.searchParams.get("limit") || 25);
      const mode = url.searchParams.get("mode");
      const board = getLeaderboard(limit, mode);
      board.traders = (board.traders || []).map((t) => ({ ...t, id: publicId(t.id) }));
      return sendJson(res, 200, board);
    }

    // ─── 1-Tap Non-Custodial Lighter 0.00%-Fee Session Registration (Official ChangePubKey Flow) ───
    if (url.pathname === "/api/lighter/prepare-session" && req.method === "POST") {
      const body = await readJson(req);
      let accIdx = Number(body.accountIndex || 0);
      const addr = String(body.address || "").trim();
      const keyIdx = Math.min(254, Math.max(4, Math.round(Number(body.apiKeyIndex || 42))));

      if (!accIdx && /^0x[a-fA-F0-9]{40}$/.test(addr)) {
        const accJson = await getJson(`${LIGHTER_REST}/api/v1/account?by=l1_address&value=${addr}`);
        accIdx = Number(accJson?.accounts?.[0]?.index || 0);
      }
      if (!Number.isInteger(accIdx) || accIdx <= 0) {
        return sendJson(res, 400, {
          ok: false,
          error: "No Lighter L2 account found for this wallet yet. Deposit >= $2 USDC to Lighter first to create your free L2 account.",
        });
      }

      const py = `
import asyncio, ctypes, json, os, urllib.request
import lighter
from lighter.signer_client import decode_and_free

BASE = "${LIGHTER_REST}"
acc_idx = int(os.environ["LT_ACC_IDX"])
key_idx = int(os.environ["LT_KEY_IDX"])

async def main():
    priv, pub, err = lighter.create_api_key()
    if err:
        print(json.dumps({"ok": False, "error": f"Keygen failed: {err}"}))
        return
    nonce_req = urllib.request.Request(f"{BASE}/api/v1/nextNonce?account_index={acc_idx}&api_key_index={key_idx}", headers={"User-Agent": "Mozilla/5.0"})
    nonce_data = json.loads(urllib.request.urlopen(nonce_req, timeout=10).read())
    nonce = int(nonce_data.get("nonce", 0))
    client = lighter.SignerClient(url=BASE, account_index=acc_idx, api_private_keys={key_idx: priv})
    try:
        res = client.signer.SignChangePubKey(ctypes.c_char_p(pub.encode("utf-8")), 0, nonce, key_idx, acc_idx)
        err_str = decode_and_free(res.err)
        tx_info = decode_and_free(res.txInfo)
        msg = decode_and_free(res.messageToSign)
        if err_str:
            print(json.dumps({"ok": False, "error": err_str}))
            return
        print(json.dumps({
            "ok": True,
            "accountIndex": acc_idx,
            "apiKeyIndex": key_idx,
            "apiPrivateKey": priv,
            "apiPublicKey": pub,
            "txType": int(res.txType),
            "txInfo": tx_info,
            "messageToSign": msg,
        }))
    finally:
        await client.close()

asyncio.run(main())
`;
      const parsed = await runLighterPy(
        py,
        { LT_ACC_IDX: String(accIdx), LT_KEY_IDX: String(keyIdx) },
        20_000
      );
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    if (url.pathname === "/api/lighter/commit-session" && req.method === "POST") {
      const body = await readJson(req);
      const txType = Number(body.txType || 8);
      let l1Sig = String(body.l1Signature || "").trim();
      if (l1Sig.length === 132) {
        const vHex = l1Sig.slice(130).toLowerCase();
        if (vHex === "00") l1Sig = `${l1Sig.slice(0, 130)}1b`;
        else if (vHex === "01") l1Sig = `${l1Sig.slice(0, 130)}1c`;
      }
      if (!/^0x[a-fA-F0-9]{128,134}$/.test(l1Sig)) {
        return sendJson(res, 400, { ok: false, error: "Invalid L1 wallet signature." });
      }
      let txInfoObj;
      try {
        txInfoObj = typeof body.txInfo === "string" ? JSON.parse(body.txInfo) : body.txInfo;
      } catch {
        return sendJson(res, 400, { ok: false, error: "Invalid ChangePubKey txInfo payload." });
      }
      txInfoObj.L1Sig = l1Sig;
      const form = new URLSearchParams({
        tx_type: String(txType),
        tx_info: JSON.stringify(txInfoObj),
      });
      const sendRes = await fetch(`${LIGHTER_REST}/api/v1/sendTx`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": BROWSER_UA,
          Accept: "application/json",
        },
        body: form.toString(),
      });
      const sendJsonData = await sendRes.json().catch(() => ({}));
      if (!sendRes.ok || (sendJsonData?.code && Number(sendJsonData.code) !== 200)) {
        return sendJson(res, 400, {
          ok: false,
          error: sendJsonData?.message || sendJsonData?.error || `Lighter sendTx failed (HTTP ${sendRes.status})`,
          raw: sendJsonData,
        });
      }
      return sendJson(res, 200, {
        ok: true,
        txHash: sendJsonData?.tx_hash || sendJsonData?.txHash || "",
        raw: sendJsonData,
      });
    }

    // ─── Stateless Non-Custodial Lighter 0.00%-Fee Execution Relay (Supports all 45 Markets!) ───
    if (url.pathname === "/api/lighter/execute" && req.method === "POST") {
      const body = await readJson(req);
      const { accIdx, keyIdx, pk } = validateLighterAuth(body);
      const parsed = await runLighterExecute({
        accIdx,
        keyIdx,
        pk,
        symbol: body.symbol,
        side: body.side,
        leverage: body.leverage,
        size: body.size,
        entryPx: body.entryPx,
        slPx: body.slPx,
        tpPx: body.tpPx,
        splitEntry: body.splitEntry,
        splitLimitPx: body.splitLimitPx,
      });
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    if (url.pathname === "/api/lighter/close" && req.method === "POST") {
      const body = await readJson(req);
      const { accIdx, keyIdx, pk } = validateLighterAuth(body);
      const parsed = await runLighterClose({
        accIdx,
        keyIdx,
        pk,
        symbol: body.symbol,
        side: body.side,
        size: body.size,
        markPx: body.markPx,
      });
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    if (url.pathname === "/api/lighter/ratchet-be" && req.method === "POST") {
      const body = await readJson(req);
      const { accIdx, keyIdx, pk } = validateLighterAuth(body);
      const parsed = await runLighterRatchetBe({
        accIdx,
        keyIdx,
        pk,
        symbol: body.symbol,
        side: body.side,
        slPx: body.slPx,
        tpPx: body.tpPx,
      });
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    // ─── /king INTERNAL TEAM SPONSORED VAULT (Max 4 Active Codes · $5.10 Sub-Accounts · Withdrawals Blocked) ───
    if (url.pathname === "/api/king/admin/overview" && req.method === "GET") {
      if (!verifyKingAdminKey(req.headers["x-king-admin-key"])) {
        return sendJson(res, 401, { error: "Invalid admin key." });
      }
      const codes = listKingCodes();
      const enrichedCodes = await Promise.all(
        codes.map(async (c) => {
          if (c.revoked) return { ...c, liveAccount: null };
          const liveAccount = await fetchLighterAccountByIndex(c.lighterAccountIndex).catch(() => null);
          return { ...c, liveAccount };
        })
      );
      return sendJson(res, 200, {
        ok: true,
        maxKingCodes: 4,
        activeKingCodes: codes.filter((c) => !c.revoked).length,
        promoVaultConfigured: /^0x[a-fA-F0-9]{64}$/.test(String(process.env.PROMO_VAULT_BASE_PK || "").trim()),
        kingCodes: enrichedCodes,
        bonusCodes: listBonusCodes(),
        bonusClaims: listBonusClaims(60),
      });
    }

    if (url.pathname === "/api/king/admin/create-code" && req.method === "POST") {
      if (!verifyKingAdminKey(req.headers["x-king-admin-key"])) {
        return sendJson(res, 401, { error: "Invalid admin key." });
      }
      const body = await readJson(req);
      const slot = createKingCode({
        code: body.code,
        label: body.label,
        lighterAccountIndex: body.lighterAccountIndex,
        lighterApiKeyIndex: body.lighterApiKeyIndex,
        apiPrivateKey: body.apiPrivateKey,
        allocatedUsd: body.allocatedUsd ?? 5.1,
      });
      return sendJson(res, 200, { ok: true, slot });
    }

    if (url.pathname === "/api/king/admin/revoke-code" && req.method === "POST") {
      if (!verifyKingAdminKey(req.headers["x-king-admin-key"])) {
        return sendJson(res, 401, { error: "Invalid admin key." });
      }
      const body = await readJson(req);
      const slot = revokeKingCode(body.code);
      return sendJson(res, 200, { ok: true, slot });
    }

    if (url.pathname === "/api/king/admin/create-bonus" && req.method === "POST") {
      if (!verifyKingAdminKey(req.headers["x-king-admin-key"])) {
        return sendJson(res, 401, { error: "Invalid admin key." });
      }
      const body = await readJson(req);
      const bonus = createBonusCode({
        code: body.code,
        amountUsd: body.amountUsd ?? 5.0,
        mode: body.mode || "instant",
        minVolumeUsd: body.minVolumeUsd ?? 0,
        maxUses: body.maxUses ?? 25,
        note: body.note || "",
      });
      return sendJson(res, 200, { ok: true, bonus });
    }

    if (url.pathname === "/api/king/admin/toggle-bonus" && req.method === "POST") {
      if (!verifyKingAdminKey(req.headers["x-king-admin-key"])) {
        return sendJson(res, 401, { error: "Invalid admin key." });
      }
      const body = await readJson(req);
      const bonus = toggleBonusCode(body.code, Boolean(body.active));
      return sendJson(res, 200, { ok: true, bonus });
    }

    if (url.pathname === "/api/king/admin/mark-bonus-paid" && req.method === "POST") {
      if (!verifyKingAdminKey(req.headers["x-king-admin-key"])) {
        return sendJson(res, 401, { error: "Invalid admin key." });
      }
      const body = await readJson(req);
      const claim = markBonusClaimPaid(String(body.claimId || ""), {
        txHash: body.txHash || null,
        status: body.status || "PAID",
      });
      return sendJson(res, 200, { ok: true, claim });
    }

    if (url.pathname === "/api/king/redeem" && req.method === "POST") {
      const body = await readJson(req);
      const redeemed = redeemKingCode(body.code, body.userId);
      const liveAccount = await fetchLighterAccountByIndex(redeemed.slot.lighterAccountIndex).catch(() => ({
        found: true,
        accountIndex: redeemed.slot.lighterAccountIndex,
        collateral: redeemed.slot.allocatedUsd,
        available: redeemed.slot.allocatedUsd,
        positions: [],
      }));
      return sendJson(res, 200, {
        ok: true,
        sessionToken: redeemed.sessionToken,
        slot: redeemed.slot,
        account: liveAccount,
      });
    }

    if (url.pathname === "/api/king/account" && req.method === "GET") {
      const creds = getKingCredentialsByToken(req.headers["x-king-session"]);
      if (!creds) return sendJson(res, 401, { error: "Sponsored session expired or revoked." });
      const account = await fetchLighterAccountByIndex(creds.accountIndex);
      return sendJson(res, 200, {
        ok: true,
        slot: {
          code: creds.code,
          slotNum: creds.slotNum,
          label: creds.label,
          lighterAccountIndex: creds.accountIndex,
          allocatedUsd: creds.allocatedUsd,
          withdrawalsBlocked: true,
          custody: "ADMIN_VAULT",
        },
        account,
      });
    }

    if (url.pathname === "/api/king/execute" && req.method === "POST") {
      const creds = getKingCredentialsByToken(req.headers["x-king-session"]);
      if (!creds) return sendJson(res, 401, { error: "Sponsored session expired or revoked." });
      if (PROTECTED_MASTER_LIGHTER_ACCOUNTS.has(creds.accountIndex) || creds.accountIndex < 100_000_000_000) {
        return sendJson(res, 403, { error: "Master vault accounts are blocked from sponsored execution." });
      }
      const body = await readJson(req);
      const parsed = await runLighterExecute({
        accIdx: creds.accountIndex,
        keyIdx: creds.apiKeyIndex,
        pk: creds.apiPrivateKey,
        symbol: body.symbol,
        side: body.side,
        leverage: body.leverage,
        size: body.size,
        entryPx: body.entryPx,
        slPx: body.slPx,
        tpPx: body.tpPx,
        splitEntry: body.splitEntry,
        splitLimitPx: body.splitLimitPx,
      });
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    if (url.pathname === "/api/king/close" && req.method === "POST") {
      const creds = getKingCredentialsByToken(req.headers["x-king-session"]);
      if (!creds) return sendJson(res, 401, { error: "Sponsored session expired or revoked." });
      if (PROTECTED_MASTER_LIGHTER_ACCOUNTS.has(creds.accountIndex) || creds.accountIndex < 100_000_000_000) {
        return sendJson(res, 403, { error: "Master vault accounts are blocked from sponsored execution." });
      }
      const body = await readJson(req);
      const parsed = await runLighterClose({
        accIdx: creds.accountIndex,
        keyIdx: creds.apiKeyIndex,
        pk: creds.apiPrivateKey,
        symbol: body.symbol,
        side: body.side,
        size: body.size,
        markPx: body.markPx,
      });
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    if (url.pathname === "/api/king/ratchet-be" && req.method === "POST") {
      const creds = getKingCredentialsByToken(req.headers["x-king-session"]);
      if (!creds) return sendJson(res, 401, { error: "Sponsored session expired or revoked." });
      const body = await readJson(req);
      const parsed = await runLighterRatchetBe({
        accIdx: creds.accountIndex,
        keyIdx: creds.apiKeyIndex,
        pk: creds.apiPrivateKey,
        symbol: body.symbol,
        side: body.side,
        slPx: body.slPx,
        tpPx: body.tpPx,
      });
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    // ─── /bonus USER-CUSTODY $5.00 ONBOARDING BONUS (Sybil-Proof · Direct to User Wallet) ───
    if (url.pathname === "/api/bonus/status" && req.method === "GET") {
      const wallet = String(url.searchParams.get("wallet") || "").trim();
      const claim = wallet ? getBonusClaimByWallet(wallet) : null;
      return sendJson(res, 200, {
        ok: true,
        claim,
        promoVaultReady: /^0x[a-fA-F0-9]{64}$/.test(String(process.env.PROMO_VAULT_BASE_PK || "").trim()),
      });
    }

    if (url.pathname === "/api/bonus/claim" && req.method === "POST") {
      const body = await readJson(req);
      const ip = clientIp(req);
      let claim = claimBonusCode({
        code: body.code,
        walletAddress: body.walletAddress,
        userId: body.userId,
        ip,
      });

      const payout = await dispatchPromoBonusUsdc(claim.walletAddress, claim.amountUsd);
      if (payout.dispatched && payout.txHash) {
        claim = markBonusClaimPaid(claim.id, {
          txHash: payout.txHash,
          destinationAddress: payout.destinationAddress,
          status: "PAID",
        });
      }

      return sendJson(res, 200, {
        ok: true,
        claim,
        dispatched: Boolean(payout.dispatched),
        note: payout.dispatched
          ? `$${claim.amountUsd.toFixed(2)} USDC sent directly to your wallet on Base.`
          : payout.reason,
      });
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
      if (!/^0x[a-fA-F0-9]{40}$/.test(user) || amountUsd < 2 || amountUsd > 1_000_000) {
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
          // ZERO-FRICTION FIRST-TIME LIGHTER ACCOUNT AUTO-CREATION via official Lighter CCTP Intent Address!
          if (amountUsd < 5) {
            return sendJson(res, 400, {
              error:
                "First-time Lighter L2 activation via Base/Arbitrum requires >= $5 USDC (Lighter CCTP min). Enter $5+ to auto-create your free Lighter account right here, OR pick Hyperliquid to bridge $2–$4 instantly!",
            });
          }
          const intentForm = new URLSearchParams({
            chain_id: String(originChainId),
            from_addr: user,
            amount: amountBaseUnits,
            is_external_deposit: "false",
          });
          const intentRes = await fetch(`${LIGHTER_REST}/api/v1/createIntentAddress`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: intentForm.toString(),
          });
          const intentJson = await intentRes.json().catch(() => ({}));
          const intentAddr = String(intentJson?.intent_address || "");
          if (!intentRes.ok || !/^0x[a-fA-F0-9]{40}$/.test(intentAddr)) {
            return sendJson(res, 400, {
              error: intentJson?.message || "Could not create Lighter CCTP intent address right now. Please try again.",
            });
          }
          // Standard ERC-20 transfer(address intentAddr, uint256 amountBaseUnits)
          const calldata =
            "0xa9059cbb" +
            intentAddr.slice(2).toLowerCase().padStart(64, "0") +
            BigInt(amountBaseUnits).toString(16).padStart(64, "0");
          return sendJson(res, 200, {
            route: "lighter_cctp_intent",
            isNewAccount: true,
            intentAddress: intentAddr,
            fees: { relayer: { amountUsd: "0.00" } },
            steps: [
              {
                id: "deposit",
                items: [
                  {
                    data: {
                      to: originUsdc,
                      data: calldata,
                      value: "0x0",
                    },
                  },
                ],
              },
            ],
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

    // ─── Low-Fee Small-Cap Reverse Withdrawals (HL -> Base/Arb ~$0.02! | Lighter -> Base/Arb via Relay!) ───
    if (url.pathname === "/api/relay-withdraw-quote" && req.method === "POST") {
      const body = await readJson(req);
      const userAddr = String(body.user || "").trim();
      const source = body.source === "lighter" ? "lighter" : "hyperliquid";
      const destChainId = Number(body.destChainId || 8453);
      const amountUsd = Number(body.amountUsd || 0);
      if (!/^0x[a-fA-F0-9]{40}$/.test(userAddr) || amountUsd < 1 || amountUsd > 1_000_000) {
        return sendJson(res, 400, { error: "Enter a valid wallet address and withdrawal amount (>= $1 USDC)." });
      }
      const destUsdc =
        destChainId === 42161
          ? "0xaf88d065e77c8cC2239327C5EDb3A432268e5831"
          : "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

      let payload;
      if (source === "hyperliquid") {
        // Hyperliquid on Relay uses 8 decimals for USDC Perps (e.g. $5 = "500000000"), ~$0.02 total fee!
        payload = {
          user: userAddr,
          recipient: userAddr,
          originChainId: 1337,
          destinationChainId: destChainId,
          originCurrency: "0x00000000000000000000000000000000",
          destinationCurrency: destUsdc,
          amount: String(Math.round(amountUsd * 1e8)),
          tradeType: "EXACT_INPUT",
        };
      } else {
        let accIdx = Number(body.accountIndex || 0);
        if (!accIdx) {
          const ltAcc = await getJson(`${LIGHTER_REST}/api/v1/account?by=l1_address&value=${userAddr}`);
          accIdx = Number(ltAcc?.accounts?.[0]?.index || 0);
        }
        if (!accIdx) {
          return sendJson(res, 400, { error: "No Lighter L2 account found for this wallet." });
        }
        payload = {
          user: String(accIdx),
          recipient: userAddr,
          originChainId: 3586256,
          destinationChainId: destChainId,
          originCurrency: "0",
          destinationCurrency: destUsdc,
          amount: String(Math.round(amountUsd * 1e6)),
          tradeType: "EXACT_INPUT",
        };
      }

      const relayRes = await fetch("https://api.relay.link/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const relayJson = await relayRes.json().catch(() => ({}));
      return sendJson(res, relayRes.ok ? 200 : 400, relayJson);
    }

    // ─── Non-Custodial 1-Tap Lighter -> Base/Arbitrum USDC Instant Withdrawal (Official SignTransfer + L1Sig) ───
    if (url.pathname === "/api/lighter/prepare-withdraw" && req.method === "POST") {
      const body = await readJson(req);
      const { accIdx, keyIdx, pk } = validateLighterAuth(body);
      const recipient = String(body.recipient || "").trim();
      const destChainId = Number(body.destChainId || 8453);
      const amountUsd = Number(body.amountUsd || 0);
      if (!/^0x[a-fA-F0-9]{40}$/.test(recipient) || amountUsd < 1) {
        return sendJson(res, 400, { ok: false, error: "Valid recipient address and amount >= $1 required." });
      }
      const destUsdc =
        destChainId === 42161
          ? "0xaf88d065e77c8cC2239327C5EDb3A432268e5831"
          : "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

      const relayRes = await fetch("https://api.relay.link/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: String(accIdx),
          recipient,
          originChainId: 3586256,
          destinationChainId: destChainId,
          originCurrency: "0",
          destinationCurrency: destUsdc,
          amount: String(Math.round(amountUsd * 1e6)),
          tradeType: "EXACT_INPUT",
        }),
      });
      const q = await relayRes.json().catch(() => ({}));
      const p = q?.steps?.[0]?.items?.[0]?.data?.action?.parameters;
      if (!relayRes.ok || !p?.toAccountIndex || !p?.memo) {
        return sendJson(res, 400, { ok: false, error: q?.message || q?.error || "Relay Lighter quote unavailable." });
      }

      const py = `
import asyncio, ctypes, json, os, urllib.request
import lighter
from lighter.signer_client import decode_and_free

BASE = "${LIGHTER_REST}"
acc_idx = int(os.environ["LT_ACC_IDX"])
key_idx = int(os.environ["LT_KEY_IDX"])
priv_key = os.environ["LT_API_PK"]
to_acc = int(os.environ["LT_TO_ACC"])
asset_id = int(os.environ["LT_ASSET_ID"])
r_from = int(os.environ["LT_R_FROM"])
r_to = int(os.environ["LT_R_TO"])
amt = int(os.environ["LT_AMT"])
fee = int(os.environ["LT_FEE"])
memo = os.environ["LT_MEMO"]

async def main():
    nonce_req = urllib.request.Request(f"{BASE}/api/v1/nextNonce?account_index={acc_idx}&api_key_index={key_idx}", headers={"User-Agent": "Mozilla/5.0"})
    nonce_data = json.loads(urllib.request.urlopen(nonce_req, timeout=10).read())
    nonce = int(nonce_data.get("nonce", 0))
    client = lighter.SignerClient(url=BASE, account_index=acc_idx, api_private_keys={key_idx: priv_key})
    try:
        res = client.signer.SignTransfer(to_acc, asset_id, r_from, r_to, amt, fee, ctypes.c_char_p(memo.encode("utf-8")), 0, nonce, key_idx, acc_idx)
        err_str = decode_and_free(res.err)
        tx_info = decode_and_free(res.txInfo)
        msg = decode_and_free(res.messageToSign)
        if err_str:
            print(json.dumps({"ok": False, "error": err_str}))
            return
        print(json.dumps({
            "ok": True,
            "txType": int(res.txType),
            "txInfo": tx_info,
            "messageToSign": msg,
        }))
    finally:
        await client.close()

asyncio.run(main())
`;
      const parsed = await runLighterPy(
        py,
        {
          LT_ACC_IDX: String(accIdx),
          LT_KEY_IDX: String(keyIdx),
          LT_API_PK: pk,
          LT_TO_ACC: String(p.toAccountIndex),
          LT_ASSET_ID: String(p.assetIndex ?? 3),
          LT_R_FROM: String(p.fromRouteType ?? 0),
          LT_R_TO: String(p.toRouteType ?? 0),
          LT_AMT: String(p.amount),
          LT_FEE: String(p.usdcFee ?? 0),
          LT_MEMO: String(p.memo),
        },
        20_000
      );
      if (!parsed.ok) return sendJson(res, 400, parsed);
      const lighterTransferFeeUsd = Number(p.usdcFee ?? 0) / 1e6;
      return sendJson(res, 200, {
        ...parsed,
        relayerFeeUsd: q?.fees?.relayer?.amountUsd || "0.03",
        lighterFeeUsd: lighterTransferFeeUsd.toFixed(2),
        outAmountUsd: q?.details?.currencyOut?.amountFormatted || String(amountUsd),
        requestId: q?.steps?.[0]?.requestId || "",
      });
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
    sendJson(res, 500, { error: msg });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[SnapPerp] Live on http://0.0.0.0:${PORT} (5-Pillar Quant v6.0 · 45 Markets · 360 Variants · /king & /bonus · SQLite WAL)`);
  // Background pre-warm so EVERY phone & desktop request hits warm RAM cache in <5ms!
  void refreshFastMids().catch(() => {});
  void computeUnifiedWalls().catch(() => {});
  for (const sym of ["BTC", "ETH", "SOL", "XAU", "NVDA"]) {
    void fetchCandles(sym, "5m").catch(() => {});
  }
  setInterval(() => void refreshFastMids().catch(() => {}), 2500);
  setInterval(() => void computeUnifiedWalls().catch(() => {}), 15_000);
});
