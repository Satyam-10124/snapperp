// Server-side trade settlement. The browser never tells the server what it made.
// - Hyperliquid: sum closedPnl and fees from the user's own fills (public info API).
// - Lighter: difference in the account's realized PnL for that market, open → close (public API).

const HL_INFO = process.env.HL_INFO_URL || "https://api.hyperliquid.xyz/info";
const LIGHTER_REST = process.env.LIGHTER_REST || "https://mainnet.zklighter.elliot.ai";

async function post(url, body, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function get(url, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { Accept: "application/json" }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

export function normalizeHlCoin(raw) {
  const c = String(raw || "").replace(/^xyz:/, "");
  if (c === "GOLD") return "XAU";
  if (c === "SILVER") return "XAG";
  return c;
}

/**
 * Settle a Hyperliquid snap from fills between open and now.
 * Returns null when no closing fill exists yet (position still open).
 */
export async function hlSettlement(address, symbol, openedAt) {
  const raw = await post(HL_INFO, { type: "userFillsByTime", user: address, startTime: Math.max(0, openedAt - 15_000) });
  const fills = (Array.isArray(raw) ? raw : []).filter((f) => normalizeHlCoin(f.coin) === symbol);
  let openN = 0, openSz = 0, closeN = 0, closeSz = 0, gross = 0, fees = 0, closedAt = 0;
  for (const f of fills) {
    const px = Number(f.px || 0);
    const sz = Number(f.sz || 0);
    const dir = String(f.dir || "");
    const cPnl = Number(f.closedPnl || 0);
    fees += Number(f.fee || 0) + Number(f.builderFee || 0);
    if (dir.startsWith("Close") || Math.abs(cPnl) > 0) {
      closeN += px * sz; closeSz += sz; gross += cPnl;
      closedAt = Math.max(closedAt, Number(f.time || 0));
    } else if (dir.startsWith("Open")) {
      openN += px * sz; openSz += sz;
    }
  }
  if (closeSz <= 0) return null;
  const r4 = (n) => Number(n.toFixed(4));
  return {
    entryPx: openSz > 0 ? Number((openN / openSz).toPrecision(6)) : null,
    exitPx: Number((closeN / closeSz).toPrecision(6)),
    grossPnlUsd: r4(gross),
    feeUsd: r4(fees),
    netPnlUsd: r4(gross - fees),
    closedAt: closedAt || Date.now(),
  };
}

/** Lighter position for one market: { open, size, avgEntry, realizedPnl } or null when the account is unknown. */
export async function lighterMarketState(address, symbol) {
  const j = await get(`${LIGHTER_REST}/api/v1/account?by=l1_address&value=${address}`);
  const acc = j?.accounts?.[0] || j?.account || null;
  if (!acc) return null;
  const p = (acc.positions || []).find((x) => String(x.symbol || "").toUpperCase() === symbol);
  const realized = p && p.realized_pnl != null && Number.isFinite(Number(p.realized_pnl)) ? Number(p.realized_pnl) : null;
  return {
    open: p ? Math.abs(Number(p.position || 0)) > 0 : false,
    size: p ? Math.abs(Number(p.position || 0)) : 0,
    avgEntry: p ? Number(p.avg_entry_price || 0) : 0,
    realizedPnl: realized,
  };
}
