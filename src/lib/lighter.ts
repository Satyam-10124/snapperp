import { stringToHex, type Address, type WalletClient } from "viem";
import type { ComputedScalpPlan } from "./wall-scanner";
import type { Eip1193Provider } from "./wallet";

export interface LighterCredentials {
  accountIndex: number;
  apiKeyIndex: number;
  apiPrivateKey: string;
}

export interface LiveLighterPosition {
  symbol: string;
  side: "LONG" | "SHORT";
  size: number;
  avgEntry: number;
  uPnL: number;
  openOrders: number;
}

export interface LiveLighterAccountState {
  found: boolean;
  accountIndex: number | null;
  collateral: number;
  available: number;
  positions: LiveLighterPosition[];
}

const LT_KEY_PREFIX = "snapperp_lt_apikey_v1_";

export function loadLighterCreds(walletAddress: string | null): LighterCredentials | null {
  if (!walletAddress) return null;
  try {
    const raw = localStorage.getItem(`${LT_KEY_PREFIX}${walletAddress.toLowerCase()}`);
    if (!raw) return null;
    const p = JSON.parse(raw) as LighterCredentials;
    if (
      Number.isInteger(p.accountIndex) &&
      p.accountIndex > 0 &&
      Number.isInteger(p.apiKeyIndex) &&
      p.apiKeyIndex >= 3 &&
      p.apiKeyIndex <= 254 &&
      typeof p.apiPrivateKey === "string" &&
      p.apiPrivateKey.length >= 60
    ) {
      return p;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveLighterCreds(walletAddress: string, creds: LighterCredentials): void {
  if (creds.apiKeyIndex < 3 || creds.apiKeyIndex > 254) {
    throw new Error("Use a Trading-Only API Key Index between 3 and 254 (never 0–2).");
  }
  const cleanPk = creds.apiPrivateKey.trim().replace(/^0x/i, "");
  if (!/^[a-fA-F0-9]{64,80}$/.test(cleanPk)) {
    throw new Error("Invalid Lighter API private key hex format.");
  }
  localStorage.setItem(
    `${LT_KEY_PREFIX}${walletAddress.toLowerCase()}`,
    JSON.stringify({
      accountIndex: Number(creds.accountIndex),
      apiKeyIndex: Number(creds.apiKeyIndex),
      apiPrivateKey: cleanPk,
    })
  );
}

export function clearLighterCreds(walletAddress: string | null): void {
  if (!walletAddress) return;
  try {
    localStorage.removeItem(`${LT_KEY_PREFIX}${walletAddress.toLowerCase()}`);
  } catch {
    // ignore
  }
}

/**
 * Picks a per-device unique Lighter trading-only API key index (43..248) so activating on
 * Phone & Desktop never overwrites the same slot #42 and causes code=21120 invalid signature.
 */
export function pickDeviceLighterKeyIndex(avoidIndex?: number): number {
  const minSlot = 43;
  const maxSlot = 248;
  let slot = minSlot + Math.floor(Math.random() * (maxSlot - minSlot + 1));
  if (avoidIndex != null && slot === avoidIndex) {
    slot = slot < maxSlot ? slot + 1 : minSlot;
  }
  return slot;
}

export function isInvalidLighterKeyError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  if (e.code === "INVALID_API_KEY") return true;
  const msg = String(e.message || "");
  return /21120|invalid signature|INVALID_API_KEY|session key expired/i.test(msg);
}

const LIGHTER_PUBLIC_REST = "https://mainnet.zklighter.elliot.ai";

function parseLighterAccountPayload(j: any): LiveLighterAccountState {
  const accounts: any[] = Array.isArray(j?.accounts) ? j.accounts : [];
  if (!accounts.length) {
    return { found: false, accountIndex: null, collateral: 0, available: 0, positions: [] };
  }
  // Prefer primary account (account_type === 0) or the account with the highest collateral/positions
  const acc =
    accounts.find((a) => Number(a.account_type) === 0 && (Number(a.collateral || 0) > 0 || (a.positions || []).length > 0)) ||
    accounts.slice().sort((a, b) => Number(b.collateral || 0) - Number(a.collateral || 0))[0] ||
    accounts[0];

  const positions: LiveLighterPosition[] = (acc.positions || [])
    .filter((p: any) => Math.abs(Number(p.position || 0)) > 0 || Number(p.open_order_count || 0) > 0)
    .map((p: any) => ({
      symbol: String(p.symbol),
      side: Number(p.sign || 1) === -1 ? "SHORT" : "LONG",
      size: Math.abs(Number(p.position || 0)),
      avgEntry: Number(p.avg_entry_price || 0),
      uPnL: Number(p.unrealized_pnl || 0),
      openOrders: Number(p.open_order_count || 0),
    }));

  return {
    found: true,
    accountIndex: acc.index != null ? Number(acc.index) : acc.account_index != null ? Number(acc.account_index) : null,
    collateral: Number(acc.collateral || 0),
    available: Number(acc.available_balance || 0),
    positions,
  };
}

/**
 * Browser-first Lighter account reader: calls mainnet.zklighter.elliot.ai directly
 * (CORS Access-Control-Allow-Origin: *) to avoid CloudFront WAF captcha on datacenter IPs,
 * falling back to /api/lighter-account only if direct fetch fails.
 */
export async function fetchLiveLighterAccount(address: string): Promise<LiveLighterAccountState> {
  try {
    const directRes = await fetch(
      `${LIGHTER_PUBLIC_REST}/api/v1/account?by=l1_address&value=${encodeURIComponent(address)}`
    );
    if (directRes.ok) {
      const directJson = await directRes.json();
      if (directJson && (Array.isArray(directJson.accounts) || directJson.code === 200)) {
        return parseLighterAccountPayload(directJson);
      }
    }
  } catch {
    // fall through to backend proxy
  }

  try {
    const res = await fetch(`/api/lighter-account?address=${encodeURIComponent(address)}`);
    if (!res.ok) {
      return { found: false, accountIndex: null, collateral: 0, available: 0, positions: [] };
    }
    const j = await res.json();
    return {
      found: Boolean(j.found),
      accountIndex: j.accountIndex != null ? Number(j.accountIndex) : null,
      collateral: Number(j.collateral || 0),
      available: Number(j.available || 0),
      positions: Array.isArray(j.positions) ? j.positions : [],
    };
  } catch {
    return { found: false, accountIndex: null, collateral: 0, available: 0, positions: [] };
  }
}

/**
 * 100% Non-Custodial 0.00%-Fee Lighter L2 Execution:
 * User's browser-local trading-only API key (index 3..254, cannot withdraw!) signs via stateless TLS relay.
 */
export async function executeRealLighterScalp(
  creds: LighterCredentials,
  plan: ComputedScalpPlan
): Promise<{ avgPx: number; filledSz: number; entryTx: string; ocoTx: string }> {
  const res = await fetch("/api/lighter/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      accountIndex: creds.accountIndex,
      apiKeyIndex: creds.apiKeyIndex,
      apiPrivateKey: creds.apiPrivateKey,
      symbol: plan.market.symbol,
      side: plan.market.side,
      size: plan.size,
      leverage: plan.leverage,
      entryPx: plan.entryPx,
      slPx: plan.slPx,
      tpPx: plan.tpPx,
      splitEntry: plan.useSplitExecution,
      splitLimitPx: plan.splitLimitPx,
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    const err = new Error(json?.error || "Lighter 0%-fee scalp failed") as Error & { code?: string };
    if (json?.code) err.code = String(json.code);
    throw err;
  }
  return {
    avgPx: Number(json.avgPx || plan.entryPx),
    filledSz: Number(json.filledSz || plan.size),
    entryTx: String(json.entryTx || ""),
    ocoTx: String(json.ocoTx || ""),
  };
}

export async function closeRealLighterPosition(
  creds: LighterCredentials,
  pos: LiveLighterPosition,
  markPx?: number
): Promise<{ exitPx: number; txHash: string; fillVerified?: boolean }> {
  const res = await fetch("/api/lighter/close", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      accountIndex: creds.accountIndex,
      apiKeyIndex: creds.apiKeyIndex,
      apiPrivateKey: creds.apiPrivateKey,
      symbol: pos.symbol,
      side: pos.side,
      size: pos.size,
      ...(markPx && markPx > 0 ? { markPx } : {}),
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    const err = new Error(json?.error || "Lighter close failed") as Error & { code?: string };
    if (json?.code) err.code = String(json.code);
    throw err;
  }
  return {
    exitPx: Number(json.exitPx || markPx || pos.avgEntry),
    txHash: String(json.txHash || ""),
    fillVerified: Boolean(json.fillVerified),
  };
}

export async function ratchetRealLighterBe(
  creds: LighterCredentials,
  pos: LiveLighterPosition,
  tpPx: number
): Promise<{ newSlPx: number; txHash: string }> {
  const isLong = pos.side === "LONG";
  const newSlPx = Number((isLong ? pos.avgEntry * 1.0008 : pos.avgEntry * 0.9992).toPrecision(5));
  const res = await fetch("/api/lighter/ratchet-be", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      accountIndex: creds.accountIndex,
      apiKeyIndex: creds.apiKeyIndex,
      apiPrivateKey: creds.apiPrivateKey,
      symbol: pos.symbol,
      side: pos.side,
      slPx: newSlPx,
      tpPx,
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    const err = new Error(json?.error || "Lighter BE+ ratchet failed") as Error & { code?: string };
    if (json?.code) err.code = String(json.code);
    throw err;
  }
  return { newSlPx, txHash: String(json.txHash || "") };
}

function normalizeLighterSigV(sig: string): string {
  const clean = sig.trim().startsWith("0x") ? sig.trim() : `0x${sig.trim()}`;
  if (clean.length === 132) {
    const vHex = clean.slice(130).toLowerCase();
    if (vHex === "00") return `${clean.slice(0, 130)}1b`;
    if (vHex === "01") return `${clean.slice(0, 130)}1c`;
  }
  return clean;
}

/**
 * 1-Tap Official Lighter ChangePubKey Session Onboarding (Mobile & Desktop Bulletproof!):
 * 1. Requests a fresh Poseidon-Schnorr keypair & ChangePubKey payload (index 42, trading-only)
 * 2. Prompts the user's connected wallet for ONE standard personal_sign ("Register Lighter Account")
 *    using direct EIP-1193 personal_sign + automatic v (00/01 -> 1b/1c) normalization for mobile wallets!
 * 3. Broadcasts ChangePubKey to Lighter L2 mainnet & stores the trading-only key locally in browser storage.
 */
export async function activateLighterOneTapSession(
  walletClient: WalletClient,
  address: Address,
  accountIndex?: number | null,
  apiKeyIndex = 42,
  provider?: Eip1193Provider | null
): Promise<{ creds: LighterCredentials; txHash: string }> {
  const prepRes = await fetch("/api/lighter/prepare-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      address,
      accountIndex: accountIndex || undefined,
      apiKeyIndex,
    }),
  });
  const prep = await prepRes.json();
  if (!prepRes.ok || !prep.ok || !prep.messageToSign || !prep.apiPrivateKey) {
    throw new Error(prep?.error || "Could not prepare Lighter 1-Tap registration.");
  }

  const msgStr = String(prep.messageToSign);
  let rawSig = "";

  // Mobile-bulletproof signing: try direct EIP-1193 personal_sign (hex) -> fallback raw text -> fallback viem
  if (provider?.request) {
    try {
      rawSig = (await provider.request({
        method: "personal_sign",
        params: [stringToHex(msgStr), address],
      })) as string;
    } catch (err: any) {
      if (err?.code === 4001 || /reject|denied|cancel/i.test(String(err?.message || ""))) {
        throw err;
      }
      try {
        rawSig = (await provider.request({
          method: "personal_sign",
          params: [msgStr, address],
        })) as string;
      } catch {
        // fall through to viem
      }
    }
  }
  if (!rawSig) {
    rawSig = await walletClient.signMessage({
      account: address,
      message: msgStr,
    });
  }

  const l1Signature = normalizeLighterSigV(rawSig);

  const commitRes = await fetch("/api/lighter/commit-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      txType: prep.txType,
      txInfo: prep.txInfo,
      l1Signature,
    }),
  });
  const commit = await commitRes.json();
  if (!commitRes.ok || !commit.ok) {
    throw new Error(commit?.error || "Lighter rejected ChangePubKey registration.");
  }

  const creds: LighterCredentials = {
    accountIndex: Number(prep.accountIndex),
    apiKeyIndex: Number(prep.apiKeyIndex),
    apiPrivateKey: String(prep.apiPrivateKey).replace(/^0x/i, ""),
  };
  saveLighterCreds(address, creds);
  return { creds, txHash: String(commit.txHash || "") };
}
