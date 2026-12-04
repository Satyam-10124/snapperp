import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, "dist");
const PORT = Number(process.env.PORT || 8790);
const LIGHTER_REST = "https://mainnet.zklighter.elliot.ai";

const LIGHTER_MARKETS = [
  { symbol: "BTC", marketId: 1 },
  { symbol: "ETH", marketId: 0 },
  { symbol: "SOL", marketId: 2 },
  { symbol: "ZEC", marketId: 90 },
  { symbol: "HYPE", marketId: 24 },
  { symbol: "SUI", marketId: 16 },
  { symbol: "AAVE", marketId: 27 },
  { symbol: "AVAX", marketId: 9 },
];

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

let lighterCache = null;
let lighterCacheAt = 0;

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 32_768) reject(new Error("Payload too large"));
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

async function fetchLighterBooks() {
  if (lighterCache && Date.now() - lighterCacheAt < 5_000) return lighterCache;
  const rows = await Promise.all(
    LIGHTER_MARKETS.map(async ({ symbol, marketId }) => {
      try {
        const res = await fetch(`${LIGHTER_REST}/api/v1/orderBookOrders?market_id=${marketId}&limit=40`);
        if (!res.ok) return null;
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
        return [symbol, { marketId, bidUsd, askUsd, imbPct: Number(imbPct.toFixed(1)) }];
      } catch {
        return null;
      }
    })
  );
  const bySymbol = Object.fromEntries(rows.filter(Boolean));
  lighterCache = { updatedAt: new Date().toISOString(), bySymbol };
  lighterCacheAt = Date.now();
  return lighterCache;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (url.pathname === "/api/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "snapperp", ts: Date.now() }));
      return;
    }

    if (url.pathname === "/api/lighter-books") {
      const data = await fetchLighterBooks();
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(data));
      return;
    }

    // Read ONLY the connected user's own public Lighter L2 account (strictly non-custodial)
    if (url.pathname === "/api/lighter-account") {
      const addr = String(url.searchParams.get("address") || "").trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Valid 0x address required" }));
        return;
      }
      const r = await fetch(`${LIGHTER_REST}/api/v1/account?by=l1_address&value=${addr}`);
      if (!r.ok) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ found: false, collateral: 0, available: 0, positions: [] }));
        return;
      }
      const j = await r.json();
      const acc = j?.accounts?.[0];
      if (!acc) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ found: false, collateral: 0, available: 0, positions: [] }));
        return;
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
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(
        JSON.stringify({
          found: true,
          accountIndex: Number(acc.index || 0),
          collateral: Number(acc.collateral || 0),
          available: Number(acc.available_balance || 0),
          positions,
        })
      );
      return;
    }

    // Live Relay quote for $0-protocol-fee Lighter L2 deposits (chainId 3586256) from Base or Arbitrum USDC
    if (url.pathname === "/api/relay-quote" && req.method === "POST") {
      const body = await readJson(req);
      const user = String(body.user || "");
      const originChainId = Number(body.originChainId || 8453); // 8453=Base, 42161=Arbitrum
      const amountUsd = Number(body.amountUsd || 0);
      if (!/^0x[a-fA-F0-9]{40}$/.test(user) || amountUsd < 5 || amountUsd > 100000) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Enter a valid wallet address and deposit amount (>= $5 USDC)." }));
        return;
      }
      const originUsdc =
        originChainId === 42161
          ? "0xaf88d065e77c8cC2239327C5EDb3A432268e5831"
          : "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
      const amountBaseUnits = String(Math.round(amountUsd * 1e6));
      const relayRes = await fetch("https://api.relay.link/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user,
          originChainId,
          destinationChainId: 3586256, // Lighter L2 mainnet
          originCurrency: originUsdc,
          destinationCurrency: "0x0000000000000000000000000000000000000000",
          amount: amountBaseUnits,
          tradeType: "EXACT_INPUT",
        }),
      });
      const relayJson = await relayRes.json().catch(() => ({}));
      res.writeHead(relayRes.ok ? 200 : 400, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(relayJson));
      return;
    }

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
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: err?.message || "Server error" }));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[SnapPerp] Live on http://0.0.0.0:${PORT}`);
});
