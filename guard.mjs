// Request guards: per-IP rate limits (Docker Caddy & localhost aware) and public-id masking.
import crypto from "node:crypto";

const buckets = new Map(); // key -> { tokens, at }

/**
 * Client IP: trusts X-Forwarded-For from localhost AND private Docker bridge IPs (e.g. chronos-caddy 172.16-31.x.x)
 * so production users behind Dockerized Caddy never share a single rate-limit bucket.
 */
export function clientIp(req) {
  const rawRemote = String(req.socket?.remoteAddress || "");
  const remote = rawRemote.replace(/^::ffff:/, "");
  const isTrustedProxy =
    remote === "127.0.0.1" ||
    remote === "::1" ||
    /^10\./.test(remote) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(remote);
  const xff = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return isTrustedProxy && xff ? xff : remote;
}

const LIMITS = {
  auth: { cap: 30, perMin: 30 },
  relay: { cap: 20, perMin: 20 },   // Lighter python signer
  write: { cap: 150, perMin: 150 }, // snaps, profile
  read: { cap: 600, perMin: 600 },  // walls, candles, leaderboard
};

export function routeClass(method, path) {
  if (path.startsWith("/api/auth") || path.startsWith("/api/bonus") || path.startsWith("/api/king/admin") || path === "/api/king/redeem") return "auth";
  if (path.startsWith("/api/lighter/") || path.startsWith("/api/king/")) return "relay";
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

/** Public pages never expose raw guest/user ids. */
export const publicId = (id) =>
  id ? "u_" + crypto.createHash("sha256").update(String(id)).digest("hex").slice(0, 12) : null;
