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
