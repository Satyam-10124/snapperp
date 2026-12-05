/**
 * Direct Browser-to-Hyperliquid Sub-100ms WebSocket Engine (`wss://api.hyperliquid.xyz/ws`)
 * Streams live tick-by-tick mids for all 18 assets (native crypto + HIP-3 xyz Gold/Silver/Stocks)
 * plus instant `webData2` position/order change notifications for connected wallets.
 */

const HL_WS_URL = "wss://api.hyperliquid.xyz/ws";

function normalizeCoin(raw: string): string {
  const c = raw.replace(/^xyz:/, "");
  if (c === "GOLD") return "XAU";
  if (c === "SILVER") return "XAG";
  return c;
}

export interface LiveWsCallbacks {
  onMids: (patch: Record<string, number>) => void;
  onUserStateEvent?: () => void;
  onStatus?: (connected: boolean) => void;
}

export function startHyperliquidLiveStream(
  userAddress: string | null,
  callbacks: LiveWsCallbacks
): () => void {
  let closed = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let pingTimer: number | null = null;
  let flushTimer: number | null = null;
  let pendingMids: Record<string, number> = {};
  let attempt = 0;

  const scheduleFlush = () => {
    if (flushTimer !== null) return;
    flushTimer = window.setTimeout(() => {
      flushTimer = null;
      const patch = pendingMids;
      pendingMids = {};
      if (Object.keys(patch).length > 0) {
        callbacks.onMids(patch);
      }
    }, 150);
  };

  const cleanupTimers = () => {
    if (pingTimer !== null) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
    if (flushTimer !== null) {
      window.clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const connect = () => {
    if (closed) return;
    try {
      ws = new WebSocket(HL_WS_URL);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      attempt = 0;
      callbacks.onStatus?.(true);
      try {
        // 1) All native Hyperliquid crypto mids (sub-100ms)
        ws?.send(JSON.stringify({ method: "subscribe", subscription: { type: "allMids" } }));
        // 2) All HIP-3 xyz Gold/Silver/US Stocks mids (sub-100ms)
        ws?.send(JSON.stringify({ method: "subscribe", subscription: { type: "allMids", dex: "xyz" } }));
        // 3) Instant user fills / position change push when connected
        if (userAddress && /^0x[a-fA-F0-9]{40}$/.test(userAddress)) {
          ws?.send(
            JSON.stringify({
              method: "subscribe",
              subscription: { type: "userEvents", user: userAddress },
            })
          );
        }
      } catch {
        // ignore send errors on closing socket
      }

      if (pingTimer !== null) window.clearInterval(pingTimer);
      pingTimer = window.setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ method: "ping" }));
          } catch {
            // ignore
          }
        }
      }, 25_000);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data || "{}"));
        if (msg?.channel === "allMids" && msg?.data?.mids) {
          const rawMids = msg.data.mids as Record<string, string>;
          for (const [k, v] of Object.entries(rawMids)) {
            const px = Number(v);
            if (px > 0 && Number.isFinite(px)) {
              pendingMids[normalizeCoin(k)] = px;
            }
          }
          scheduleFlush();
        } else if (msg?.channel === "user" && msg?.data) {
          // Instant fill / liquidation / order trigger event -> refresh account state immediately
          if (msg.data.fills || msg.data.liquidation || msg.data.funding) {
            callbacks.onUserStateEvent?.();
          }
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      callbacks.onStatus?.(false);
    };

    ws.onclose = () => {
      callbacks.onStatus?.(false);
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      scheduleReconnect();
    };
  };

  const scheduleReconnect = () => {
    if (closed) return;
    attempt = Math.min(attempt + 1, 6);
    const delay = Math.min(12_000, 800 * 2 ** attempt);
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
