// Request guards: per-IP rate limits and public-id masking.
import crypto from "node:crypto";

const buckets = new Map(); // key -> { tokens, at }

/** Client IP. Only trusts X-Forwarded-For when the request comes from the local reverse proxy (Caddy). */
export function clientIp(req) {
  const remote = req.socket?.remoteAddress || "";
  const local = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
  const xff = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return local && xff ? xff : remote;
}

const LIMITS = {
  auth: { cap: 20, perMin: 20 },       // nonce + session
  relay: { cap: 12, perMin: 12 },      // Lighter python relay (spawns a process)
  write: { cap: 120, perMin: 120 },    // snaps, profile (shared mobile NATs need headroom)
  read: { cap: 600, perMin: 600 },     // walls, candles, leaderboard (shared mobile NATs need headroom)
};

export function routeClass(method, path) {
  if (path.startsWith("/api/auth")) return "auth";
  if (path.startsWith("/api/lighter/")) return "relay";
  if (method !== "GET") return "write";
  return "read";
}

/** Token bucket. Returns seconds to wait, or 0 if allowed. */
export function rateLimit(ip, cls) {
  const { cap, perMin } = LIMITS[cls] || LIMITS.read;
  const key = `${cls}:${ip}`;
  const now = Date.now();
  const b = buckets.get(key) || { tokens: cap, at: now };
  b.tokens = Math.min(cap, b.tokens + ((now - b.at) / 60_000) * perMin);
  b.at = now;
  if (b.tokens < 1) {
    buckets.set(key, b);
    return Math.ceil(((1 - b.tokens) / perMin) * 60);
  }
  b.tokens -= 1;
  buckets.set(key, b);
  return 0;
}

setInterval(() => {
  const cutoff = Date.now() - 10 * 60_000;
  for (const [k, b] of buckets) if (b.at < cutoff) buckets.delete(k);
}, 60_000).unref();

/** Public pages never expose raw user ids (guest ids are bearer-ish secrets). */
export const publicId = (id) =>
  id ? "u_" + crypto.createHash("sha256").update(String(id)).digest("hex").slice(0, 12) : null;
