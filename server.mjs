import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);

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

let lighterBooksMetaCache = null;
let lighterBooksMetaAt = 0;

async function getLighterMarketMeta(symbol) {
  if (!lighterBooksMetaCache || Date.now() - lighterBooksMetaAt > 60_000) {
    const r = await fetch(`${LIGHTER_REST}/api/v1/orderBooks`);
    if (r.ok) {
      const j = await r.json();
      lighterBooksMetaCache = j.order_books || [];
      lighterBooksMetaAt = Date.now();
    }
  }
  const mkt = (lighterBooksMetaCache || []).find(
    (b) => b.symbol === symbol && b.market_type === "perp" && b.status === "active"
  );
  if (!mkt) throw new Error(`${symbol}-PERP not active on Lighter`);
  return mkt;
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
import {
  closeSnap,
  createSnap,
  getLeaderboard,
  getPublicSnap,
  getRecentGlobalSnaps,
  getUserWithSnaps,
  lockSnapBe,
  resetUserPaper,
  updateUserProfile,
  upsertSession,
} from "./db.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, "dist");
const PORT = Number(process.env.PORT || 8790);
const LIGHTER_REST = "https://mainnet.zklighter.elliot.ai";

const WATCH_COINS = [
  { symbol: "BTC", marketId: 1, bnSym: "BTCUSDT", pxDec: 1 },
  { symbol: "ETH", marketId: 0, bnSym: "ETHUSDT", pxDec: 2 },
  { symbol: "SOL", marketId: 2, bnSym: "SOLUSDT", pxDec: 2 },
  { symbol: "HYPE", marketId: 24, bnSym: null, pxDec: 2 },
  { symbol: "ZEC", marketId: 90, bnSym: "ZECUSDT", pxDec: 2 },
  { symbol: "SUI", marketId: 16, bnSym: "SUIUSDT", pxDec: 4 },
  { symbol: "AAVE", marketId: 27, bnSym: "AAVEUSDT", pxDec: 2 },
  { symbol: "AVAX", marketId: 9, bnSym: "AVAXUSDT", pxDec: 2 },
];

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

let lighterCache = { updatedAt: "", bySymbol: {} };
let lighterCacheAt = 0;

async function fetchLighterBooks() {
  if (Date.now() - lighterCacheAt < 8_000 && Object.keys(lighterCache.bySymbol).length >= 5) {
    return lighterCache;
  }
  const bySymbol = { ...lighterCache.bySymbol };
  for (const { symbol, marketId } of WATCH_COINS) {
    try {
      const res = await fetch(`${LIGHTER_REST}/api/v1/orderBookOrders?market_id=${marketId}&limit=40`);
      if (res.ok) {
        const ob = await res.json();
        const bidUsd = (ob.bids || []).reduce(
          (s, o) => s + Number(o.price || 0) * Number(o.remaining_base_amount || 0),
          0
        );
        const askUsd = (ob.asks || []).reduce(
          (s, o) => s + Number(o.price || 0) * Number(o.remaining_base_amount || 0),
          0
        );
        const imbPct = bidUsd + askUsd > 0 ? ((bidUsd - askUsd) / (bidUsd + askUsd)) * 100 : 0;
        bySymbol[symbol] = { marketId, bidUsd, askUsd, imbPct: Number(imbPct.toFixed(1)) };
      }
    } catch {
      // keep previous value on transient error
    }
    await sleep(75);
  }
  lighterCache = { updatedAt: new Date().toISOString(), bySymbol };
  lighterCacheAt = Date.now();
  return lighterCache;
}

const candleCache = new Map();

async function fetchCandles(coin, interval) {
  const cleanCoin = WATCH_COINS.some((c) => c.symbol === coin) ? coin : "BTC";
  const cleanInt = INTERVAL_MS[interval] ? interval : "5m";
  const key = `${cleanCoin}:${cleanInt}`;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < 8_000) return cached.data;

  const bars = 150;
  const endTime = Date.now();
  const startTime = endTime - INTERVAL_MS[cleanInt] * (bars + 6);

  const hlRes = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "candleSnapshot",
      req: { coin: cleanCoin, interval: cleanInt, startTime, endTime },
    }),
  });
  const raw = hlRes.ok ? await hlRes.json() : [];
  const candles = (Array.isArray(raw) ? raw : []).slice(-bars).map((c) => ({
    t: Number(c.t || c.T || 0),
    o: Number(c.o),
    h: Number(c.h),
    l: Number(c.l),
    c: Number(c.c),
    v: Number(c.v || 0),
  }));

  const data = { coin: cleanCoin, interval: cleanInt, updatedAt: new Date().toISOString(), candles };
  candleCache.set(key, { at: Date.now(), data });
  return data;
}

let wallsCache = null;
let wallsCacheAt = 0;

async function fetchUnifiedWalls() {
  if (wallsCache && Date.now() - wallsCacheAt < 5_000) return wallsCache;

  const [hlMetaRes, ltData] = await Promise.all([
    fetch("https://api.hyperliquid.xyz/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetchLighterBooks(),
  ]);

  const universe = hlMetaRes?.[0]?.universe || [];
  const ctxs = hlMetaRes?.[1] || [];
  const hlInfoByCoin = new Map();
  const mids = {};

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

  const rows = await Promise.all(
    WATCH_COINS.map(async (item) => {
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

      const hlBids = (hlBook?.levels?.[0] || []).slice(0, 20).reduce((s, o) => s + Number(o.px) * Number(o.sz), 0);
      const hlAsks = (hlBook?.levels?.[1] || []).slice(0, 20).reduce((s, o) => s + Number(o.px) * Number(o.sz), 0);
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
        for (const [ps, ss] of bnDepth.bids) {
          const p = Number(ps);
          const v = p * Number(ss);
          if (p >= mid * 0.995) b05 += v;
          if (p >= mid * 0.992 && v > maxB.usd) maxB = { px: p, usd: v };
        }
        for (const [ps, ss] of bnDepth.asks) {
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
        const totV = slice.reduce((s, k) => s + Number(k[5] || 0), 0);
        const tbV = slice.reduce((s, k) => s + Number(k[9] || 0), 0);
        if (totV > 0) takerBuy5mPct = (tbV / totV) * 100;
      }

      const ltEntry = ltData.bySymbol[item.symbol];
      const ltImbPct = ltEntry?.imbPct ?? 0;
      const compositeWallPct = item.bnSym
        ? ltEntry
          ? bnImbPct * 0.5 + hlImbPct * 0.3 + ltImbPct * 0.2
          : bnImbPct * 0.62 + hlImbPct * 0.38
        : ltEntry
          ? hlImbPct * 0.65 + ltImbPct * 0.35
          : hlImbPct;

      const side = compositeWallPct >= 0 ? "LONG" : "SHORT";
      const absComp = Math.abs(compositeWallPct);
      const flowAligned = (side === "LONG" && takerBuy5mPct >= 52) || (side === "SHORT" && takerBuy5mPct <= 48);
      const confidence = Math.min(96, Math.round(52 + absComp * 0.55 + (flowAligned ? 10 : -4)));
      const vibeTag =
        side === "LONG"
          ? absComp >= 25
            ? `Bid Wall +${Math.round(compositeWallPct)}%`
            : `Bid Shelf +${Math.round(compositeWallPct)}%`
          : absComp >= 25
            ? `Ask Ceiling ${Math.round(compositeWallPct)}%`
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

  const markets = rows.filter(Boolean).sort((a, b) => Math.abs(b.compositeWallPct) - Math.abs(a.compositeWallPct));
  wallsCache = { updatedAt: new Date().toISOString(), markets, mids };
  wallsCacheAt = Date.now();
  return wallsCache;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (url.pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, service: "snapperp", db: "sqlite-wal", ts: Date.now() });
    }

    if (url.pathname === "/api/walls") {
      return sendJson(res, 200, await fetchUnifiedWalls());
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
      const data = upsertSession({
        walletAddress: body.walletAddress,
        guestId: body.guestId,
        referredBy: body.referredBy,
      });
      return sendJson(res, 200, data);
    }

    if (url.pathname === "/api/user/profile" && req.method === "PATCH") {
      const body = await readJson(req);
      const data = updateUserProfile(String(body.userId || ""), { handle: body.handle });
      return sendJson(res, 200, data);
    }

    if (url.pathname === "/api/user/reset-paper" && req.method === "POST") {
      const body = await readJson(req);
      const data = resetUserPaper(String(body.userId || ""));
      return sendJson(res, 200, data);
    }

    if (url.pathname === "/api/user") {
      const userId = String(url.searchParams.get("id") || "");
      const data = getUserWithSnaps(userId);
      if (!data) return sendJson(res, 404, { error: "User not found" });
      return sendJson(res, 200, data);
    }

    if (url.pathname === "/api/snaps" && req.method === "POST") {
      const body = await readJson(req);
      const data = createSnap(String(body.userId || ""), body);
      return sendJson(res, 200, data);
    }

    if (url.pathname === "/api/snaps/recent") {
      const limit = Number(url.searchParams.get("limit") || 30);
      const mode = url.searchParams.get("mode");
      return sendJson(res, 200, { snaps: getRecentGlobalSnaps(limit, mode) });
    }

    if (url.pathname.startsWith("/api/snaps/") && req.method === "PATCH") {
      const snapId = decodeURIComponent(url.pathname.slice("/api/snaps/".length));
      const body = await readJson(req);
      if (body.action === "lock_be") {
        return sendJson(res, 200, lockSnapBe(snapId, body.slPx));
      }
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
      return sendJson(res, 200, getLeaderboard(limit, mode));
    }

    // ─── Stateless Non-Custodial Lighter 0.00%-Fee Execution Relay ───
    // User passes their OWN trading-only API key (index 3..254, cannot withdraw) over TLS; NEVER stored or logged!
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
          ...process.env,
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
          ...process.env,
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
          ...process.env,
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
      const r = await fetch(`${LIGHTER_REST}/api/v1/account?by=l1_address&value=${addr}`);
      if (!r.ok) {
        return sendJson(res, 200, { found: false, accountIndex: null, collateral: 0, available: 0, positions: [] });
      }
      const j = await r.json();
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
        const ltAccRes = await fetch(`${LIGHTER_REST}/api/v1/account?by=l1_address&value=${user}`).then((r) =>
          r.ok ? r.json() : null
        );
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
    sendJson(res, 500, { error: err?.message || "Server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[SnapPerp] Live on http://0.0.0.0:${PORT} (SQLite WAL + Candles + 3-DEX Engine)`);
});
