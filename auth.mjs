// Session auth for SnapPerp.
// - Guests get a signed token bound to their guest id.
// - Wallets prove ownership by signing a one-time nonce message (SIWE-style); works for EOAs and
//   smart wallets (ERC-1271/6492) via viem's publicClient.verifyMessage.
// Tokens are HMAC-signed, stateless, and carry the user id. Every mutating API derives the user from
// the token, never from the request body.
import crypto from "node:crypto";
import { createPublicClient, http, verifyMessage } from "viem";
import { arbitrum } from "viem/chains";

const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
if (!process.env.SESSION_SECRET) {
  console.warn("[SnapPerp] SESSION_SECRET not set: using a random secret, sessions reset on restart.");
}
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const NONCE_TTL_MS = 5 * 60 * 1000;
const APP_DOMAIN = process.env.APP_DOMAIN || "snapperp.tech";

const publicClient = createPublicClient({ chain: arbitrum, transport: http(process.env.ARBITRUM_RPC_URL) });
const nonces = new Map(); // address -> { nonce, exp }

const b64u = (s) => Buffer.from(s).toString("base64url");
const sign = (payload) => crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");

export function issueToken(userId) {
  const payload = b64u(JSON.stringify({ uid: userId, exp: Date.now() + TOKEN_TTL_MS }));
  return `${payload}.${sign(payload)}`;
}

/** Returns the user id in a valid token, or null. */
export function readToken(token) {
  if (!token || typeof token !== "string") return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof uid === "string" && exp > Date.now() ? uid : null;
  } catch {
    return null;
  }
}

export function userFromRequest(req) {
  const h = req.headers["authorization"] || "";
  return readToken(h.startsWith("Bearer ") ? h.slice(7) : "");
}

export function loginMessage(address, nonce) {
  return [
    `${APP_DOMAIN} wants you to sign in with your wallet:`,
    address,
    "",
    "Sign in to SnapPerp. This signature costs nothing and cannot move funds.",
    "",
    `Nonce: ${nonce}`,
  ].join("\n");
}

export function createNonce(address) {
  const addr = String(address || "").toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(addr)) throw new Error("Invalid address");
  const nonce = crypto.randomBytes(12).toString("hex");
  nonces.set(addr, { nonce, exp: Date.now() + NONCE_TTL_MS });
  return { nonce, message: loginMessage(address, nonce) };
}

/** Verifies the signed nonce message; consumes the nonce. Returns the lowercase address. */
export async function verifyWalletLogin(address, signature) {
  const addr = String(address || "").toLowerCase();
  const entry = nonces.get(addr);
  nonces.delete(addr);
  if (!entry || entry.exp < Date.now()) throw new Error("Login expired, try again");
  const message = loginMessage(address, entry.nonce);
  // Plain wallets (EOA): verify locally, no RPC. Smart wallets (ERC-1271/6492): ask the chain.
  let ok = await verifyMessage({ address: addr, message, signature }).catch(() => false);
  if (!ok) ok = await publicClient.verifyMessage({ address: addr, message, signature }).catch(() => false);
  if (!ok) throw new Error("Signature check failed");
  return addr;
}

// sweep expired nonces
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of nonces) if (v.exp < now) nonces.delete(k);
}, 60_000).unref();
