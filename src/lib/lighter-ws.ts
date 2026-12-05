// Direct Browser-to-Lighter L2 Sub-50ms WebSocket Stream
// Streams EXACT Lighter mark_price, best_bid, best_ask (market_stats/all) + live positions/uPnL (account_all/{index})
// Eliminates cross-exchange price drift between Lighter's desktop terminal and SnapPerp!

import type { LiveLighterPosition } from "./lighter";

export interface LighterMarkTick {
  symbol: string;
  marketId: number;
  markPx: number;
  midPx: number;
  bestBid: number;
  bestAsk: number;
  indexPx: number;
}

export interface LighterAccountWsPatch {
  collateral?: number;
  positions?: LiveLighterPosition[];
}

export interface LighterStreamHandlers {
  onMarks: (patch: Record<string, LighterMarkTick>) => void;
  onAccountPatch?: (patch: LighterAccountWsPatch) => void;
  onStatus?: (connected: boolean) => void;
}

const LIGHTER_WS_URL = "wss://mainnet.zklighter.elliot.ai/stream";

export function startLighterLiveStream(
  accountIndex: number | null | undefined,
  handlers: LighterStreamHandlers
): () => void {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") {
    return () => {};
  }

  let closed = false;
  let ws: WebSocket | null = null;
  let pingTimer: number | null = null;
  let reconnectTimer: number | null = null;
  let attempt = 0;

  const cleanupTimers = () => {
    if (pingTimer !== null) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const ingestMarketStats = (statsObj: Record<string, Record<string, unknown>>) => {
    const patch: Record<string, LighterMarkTick> = {};
    let count = 0;
    for (const raw of Object.values(statsObj || {})) {
      if (!raw || typeof raw !== "object") continue;
      const sym = String(raw.symbol || "").toUpperCase();
      if (!sym) continue;
      const markPx = Number(raw.mark_price || raw.mid_price || 0);
      const midPx = Number(raw.mid_price || markPx || 0);
      const bestBid = Number(raw.best_bid_price || midPx || markPx || 0);
      const bestAsk = Number(raw.best_ask_price || midPx || markPx || 0);
      const indexPx = Number(raw.index_price || markPx || 0);
      const marketId = Number(raw.market_id ?? -1);
      if (markPx > 0) {
        patch[sym] = { symbol: sym, marketId, markPx, midPx, bestBid, bestAsk, indexPx };
        count++;
      }
    }
    if (count > 0) handlers.onMarks(patch);
  };

  const ingestAccountAll = (msg: Record<string, unknown>) => {
    if (!handlers.onAccountPatch) return;
    const out: LighterAccountWsPatch = {};
    const assets = msg.assets as Record<string, Record<string, unknown>> | undefined;
    if (assets && typeof assets === "object") {
      const usdc = Object.values(assets).find((a) => String(a?.symbol || "").toUpperCase() === "USDC");
      if (usdc) {
        const marginBal = Number(usdc.margin_balance ?? usdc.balance ?? 0);
        if (Number.isFinite(marginBal) && marginBal >= 0) out.collateral = marginBal;
      }
    }
    const rawPos = msg.positions as Record<string, Record<string, unknown>> | Array<Record<string, unknown>> | undefined;
    if (rawPos && typeof rawPos === "object") {
      const list = Array.isArray(rawPos) ? rawPos : Object.values(rawPos);
      const parsed: LiveLighterPosition[] = [];
      for (const p of list) {
        if (!p || typeof p !== "object") continue;
        const size = Math.abs(Number(p.position || 0));
        const openOrders = Number(p.open_order_count || 0);
        if (size <= 0 && openOrders <= 0) continue;
        const sym = String(p.symbol || "").toUpperCase();
        if (!sym) continue;
        parsed.push({
          symbol: sym,
          side: Number(p.sign ?? 1) === -1 ? "SHORT" : "LONG",
          size,
          avgEntry: Number(p.avg_entry_price || 0),
          uPnL: Number(p.unrealized_pnl || 0),
          openOrders,
        });
      }
      out.positions = parsed;
    }
    if (out.collateral !== undefined || out.positions !== undefined) {
      handlers.onAccountPatch(out);
    }
  };

  const connect = () => {
    if (closed) return;
    try {
      ws = new WebSocket(LIGHTER_WS_URL);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      attempt = 0;
      handlers.onStatus?.(true);
      try {
        ws?.send(JSON.stringify({ type: "subscribe", channel: "market_stats/all" }));
        if (accountIndex && accountIndex > 0) {
          ws?.send(JSON.stringify({ type: "subscribe", channel: `account_all/${accountIndex}` }));
        }
      } catch {
        // ignore
      }
      cleanupTimers();
      pingTimer = window.setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "ping" }));
          } catch {
            // ignore
          }
        }
      }, 22_000);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        const type = String(msg.type || "");
        if (type === "ping") {
          ws?.send(JSON.stringify({ type: "pong" }));
          return;
        }
        if (type === "subscribed/market_stats" || type === "update/market_stats") {
          if (msg.market_stats && typeof msg.market_stats === "object") {
            ingestMarketStats(msg.market_stats as Record<string, Record<string, unknown>>);
          }
          return;
        }
        if (type === "subscribed/account_all" || type === "update/account_all") {
          ingestAccountAll(msg);
        }
      } catch {
        // ignore malformed frame
      }
    };

    ws.onclose = () => {
      handlers.onStatus?.(false);
      cleanupTimers();
      if (!closed) scheduleReconnect();
    };

    ws.onerror = () => {
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  };

  const scheduleReconnect = () => {
    if (closed) return;
    attempt = Math.min(attempt + 1, 6);
    const delay = Math.min(12_000, 900 * 2 ** (attempt - 1));
    reconnectTimer = window.setTimeout(connect, delay);
  };

  connect();

  return () => {
    closed = true;
    cleanupTimers();
    try {
      ws?.close();
    } catch {
      // ignore
    }
    ws = null;
  };
}
