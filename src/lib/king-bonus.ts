// Typed client for /king (Sponsored Team Vault, max 4 slots, withdrawals locked) and /bonus ($5 user-custody onboarding bonus)

import type { ComputedScalpPlan } from "./wall-scanner";
import type { LiveLighterAccountState, LiveLighterPosition } from "./lighter";

const KING_SESSION_STORAGE = "snapperp_king_session_v6";

export interface KingSlotInfo {
  code: string;
  slotNum: number;
  label: string;
  lighterAccountIndex: number;
  lighterApiKeyIndex?: number;
  allocatedUsd: number;
  claimed?: boolean;
  claimedByUserId?: string | null;
  revoked?: boolean;
  withdrawalsBlocked: true;
  custody: "ADMIN_VAULT";
  createdAt?: number;
  claimedAt?: number | null;
  lastUsedAt?: number | null;
  liveAccount?: LiveLighterAccountState | null;
}

export interface ActiveKingSession {
  sessionToken: string;
  slot: KingSlotInfo;
}

export interface BonusCodeRecord {
  code: string;
  amountUsd: number;
  mode: "instant" | "volume_gate";
  minVolumeUsd: number;
  maxUses: number;
  usesCount: number;
  active: boolean;
  note: string;
  createdAt: number;
}

export interface BonusClaimRecord {
  id: string;
  code: string;
  userId: string;
  walletAddress: string;
  amountUsd: number;
  status: "PENDING" | "PAID" | "REJECTED";
  destinationAddress: string | null;
  txHash: string | null;
  createdAt: number;
  paidAt: number | null;
}

export interface KingAdminOverview {
  ok: boolean;
  maxKingCodes: number;
  activeKingCodes: number;
  promoVaultConfigured: boolean;
  kingCodes: KingSlotInfo[];
  bonusCodes: BonusCodeRecord[];
  bonusClaims: BonusClaimRecord[];
}

export function loadSavedKingSession(): ActiveKingSession | null {
  try {
    const raw = localStorage.getItem(KING_SESSION_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.sessionToken && parsed?.slot?.code) return parsed as ActiveKingSession;
    return null;
  } catch {
    return null;
  }
}

export function saveKingSession(session: ActiveKingSession | null): void {
  try {
    if (!session) localStorage.removeItem(KING_SESSION_STORAGE);
    else localStorage.setItem(KING_SESSION_STORAGE, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export async function redeemKingAccessCode(
  code: string,
  userId: string
): Promise<{ session: ActiveKingSession; account: LiveLighterAccountState }> {
  const res = await fetch("/api/king/redeem", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: code.trim().toUpperCase(), userId }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Could not redeem team code.");
  const session: ActiveKingSession = { sessionToken: json.sessionToken, slot: json.slot };
  saveKingSession(session);
  return { session, account: json.account };
}

export async function fetchKingSponsoredAccount(
  sessionToken: string
): Promise<{ slot: KingSlotInfo; account: LiveLighterAccountState } | null> {
  const res = await fetch("/api/king/account", {
    headers: { "X-King-Session": sessionToken },
  });
  if (res.status === 401) return null;
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Failed to load sponsored account");
  return { slot: json.slot, account: json.account };
}

export async function executeKingSponsoredScalp(
  sessionToken: string,
  plan: ComputedScalpPlan
): Promise<{ entryTx: string; limitTx: string; ocoTx: string; filledSz: number; avgPx: number }> {
  const res = await fetch("/api/king/execute", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-King-Session": sessionToken,
    },
    body: JSON.stringify({
      symbol: plan.market.symbol,
      side: plan.market.side,
      size: plan.size,
      leverage: plan.leverage,
      slPx: plan.slPx,
      tpPx: plan.tpPx,
      splitEntry: plan.useSplitExecution,
      splitLimitPx: plan.splitLimitPx,
    }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Sponsored Lighter order failed");
  return {
    entryTx: json.entryTx || "",
    limitTx: json.limitTx || "",
    ocoTx: json.ocoTx || "",
    filledSz: Number(json.filledSz || plan.size),
    avgPx: Number(json.avgPx || plan.entryPx),
  };
}

export async function closeKingSponsoredPosition(
  sessionToken: string,
  pos: LiveLighterPosition,
  markPx?: number
): Promise<{ txHash: string; exitPx: number; fillVerified?: boolean }> {
  const res = await fetch("/api/king/close", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-King-Session": sessionToken,
    },
    body: JSON.stringify({
      symbol: pos.symbol,
      side: pos.side,
      size: pos.size,
      ...(markPx && markPx > 0 ? { markPx } : {}),
    }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Sponsored close failed");
  return {
    txHash: json.txHash || "",
    exitPx: Number(json.exitPx || markPx || pos.avgEntry),
    fillVerified: Boolean(json.fillVerified),
  };
}

export async function ratchetKingSponsoredBe(
  sessionToken: string,
  pos: LiveLighterPosition,
  tpPx: number
): Promise<{ txHash: string; newSlPx: number }> {
  const newSlPx = Number(
    (pos.side === "LONG" ? pos.avgEntry * 1.0005 : pos.avgEntry * 0.9995).toPrecision(5)
  );
  const res = await fetch("/api/king/ratchet-be", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-King-Session": sessionToken,
    },
    body: JSON.stringify({
      symbol: pos.symbol,
      side: pos.side,
      slPx: newSlPx,
      tpPx,
    }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Sponsored BE+ ratchet failed");
  return { txHash: json.txHash || "", newSlPx };
}

export async function fetchBonusStatus(
  walletAddress: string | null
): Promise<{ claim: BonusClaimRecord | null; promoVaultReady: boolean }> {
  const qs = walletAddress ? `?wallet=${encodeURIComponent(walletAddress)}` : "";
  const res = await fetch(`/api/bonus/status${qs}`);
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error || "Could not check bonus status");
  return { claim: json.claim || null, promoVaultReady: Boolean(json.promoVaultReady) };
}

export async function claimOnboardingBonus(params: {
  code: string;
  walletAddress: string;
  userId: string;
}): Promise<{ claim: BonusClaimRecord; dispatched: boolean; note: string }> {
  const res = await fetch("/api/bonus/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Bonus claim failed");
  return { claim: json.claim, dispatched: Boolean(json.dispatched), note: json.note || "" };
}

// ─── Admin Console API Calls (Protected by X-King-Admin-Key) ───

export async function fetchKingAdminOverview(adminKey: string): Promise<KingAdminOverview> {
  const res = await fetch("/api/king/admin/overview", {
    headers: { "X-King-Admin-Key": adminKey.trim() },
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Admin authentication failed");
  return json as KingAdminOverview;
}

export async function adminCreateKingCode(
  adminKey: string,
  payload: {
    code?: string;
    label?: string;
    lighterAccountIndex: number;
    lighterApiKeyIndex: number;
    apiPrivateKey: string;
    allocatedUsd?: number;
  }
): Promise<KingSlotInfo> {
  const res = await fetch("/api/king/admin/create-code", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-King-Admin-Key": adminKey.trim(),
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Could not create team code");
  return json.slot as KingSlotInfo;
}

export async function adminRevokeKingCode(adminKey: string, code: string): Promise<void> {
  const res = await fetch("/api/king/admin/revoke-code", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-King-Admin-Key": adminKey.trim(),
    },
    body: JSON.stringify({ code }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Could not revoke code");
}

export async function adminCreateBonusCode(
  adminKey: string,
  payload: {
    code?: string;
    amountUsd?: number;
    mode?: "instant" | "volume_gate";
    minVolumeUsd?: number;
    maxUses?: number;
    note?: string;
  }
): Promise<BonusCodeRecord> {
  const res = await fetch("/api/king/admin/create-bonus", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-King-Admin-Key": adminKey.trim(),
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Could not create bonus code");
  return json.bonus as BonusCodeRecord;
}

export async function adminToggleBonusCode(adminKey: string, code: string, active: boolean): Promise<void> {
  const res = await fetch("/api/king/admin/toggle-bonus", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-King-Admin-Key": adminKey.trim(),
    },
    body: JSON.stringify({ code, active }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Could not update bonus code");
}

export async function adminMarkBonusPaid(
  adminKey: string,
  claimId: string,
  txHash: string
): Promise<void> {
  const res = await fetch("/api/king/admin/mark-bonus-paid", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-King-Admin-Key": adminKey.trim(),
    },
    body: JSON.stringify({ claimId, txHash, status: "PAID" }),
  });
  const json = await res.json();
  if (!res.ok || !json?.ok) throw new Error(json?.error || "Could not update claim");
}
