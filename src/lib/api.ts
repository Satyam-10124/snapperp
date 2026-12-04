// Typed client for SnapPerp's SQLite User Management, Snaps Ledger, Candles & Leaderboard APIs

export interface DbUserProfile {
  id: string;
  walletAddress: string | null;
  handle: string;
  refCode: string;
  referredBy: string | null;
  referralCount: number;
  xp: number;
  streak: number;
  bestStreak: number;
  paperCash: number;
  winsCount: number;
  lossesCount: number;
  totalVolumeUsd: number;
  totalPnlUsd: number;
  paperStats?: {
    snapsCount: number;
    volumeUsd: number;
    pnlUsd: number;
    wins: number;
    losses: number;
  };
  liveStats?: {
    snapsCount: number;
    volumeUsd: number;
    pnlUsd: number;
    grossPnlUsd: number;
    wins: number;
    losses: number;
  };
  antiTilt: boolean;
  createdAt: number;
  lastSeenAt: number;
}

export interface DbSnapRecord {
  id: string;
  userId: string;
  handle?: string;
  walletAddress?: string;
  refCode?: string;
  symbol: string;
  side: "LONG" | "SHORT";
  mode: "PAPER" | "LIVE";
  venue?: "paper" | "hyperliquid" | "lighter";
  status: "OPEN" | "CLOSED";
  size: number;
  notionalUsd: number;
  entryPx: number;
  slPx: number;
  tpPx: number;
  beTriggerPx: number;
  beLocked: boolean;
  exitPx: number | null;
  riskUsd: number;
  pnlUsd: number;
  grossPnlUsd?: number;
  feeUsd?: number;
  rMultiple: number;
  vibeTag: string;
  reason: "MANUAL" | "TP_HIT" | "SL_HIT" | "BE_RATCHET" | null;
  txHash: string | null;
  openedAt: number;
  closedAt: number | null;
}

export interface SessionPayload {
  user: DbUserProfile;
  openSnaps: DbSnapRecord[];
  closedSnaps: DbSnapRecord[];
}

export interface CandleBar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface LeaderboardTrader {
  rank: number;
  id: string;
  handle: string;
  walletAddress: string | null;
  refCode: string;
  xp: number;
  streak: number;
  bestStreak: number;
  winsCount: number;
  lossesCount: number;
  snapsCount: number;
  winRatePct: number;
  totalVolumeUsd: number;
  totalPnlUsd: number;
  referralCount: number;
}

export interface LeaderboardResponse {
  platform: {
    totalTraders: number;
    totalSnaps: number;
    totalVolumeUsd: number;
    totalWins: number;
  };
  traders: LeaderboardTrader[];
}

const GUEST_KEY = "snapperp_guest_id_v2";

export function getOrCreateGuestId(): string {
  try {
    let id = localStorage.getItem(GUEST_KEY);
    if (!id || id.length < 6) {
      id = `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem(GUEST_KEY, id);
    }
    return id;
  } catch {
    return `g_${Date.now().toString(36)}`;
  }
}

export async function syncDbSession(params: {
  walletAddress?: string | null;
  guestId?: string | null;
  referredBy?: string | null;
}): Promise<SessionPayload | null> {
  try {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    if (!res.ok) return null;
    return (await res.json()) as SessionPayload;
  } catch {
    return null;
  }
}

export async function updateDbHandle(userId: string, handle: string): Promise<SessionPayload> {
  const res = await fetch("/api/user/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, handle }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error || "Could not update handle");
  return json as SessionPayload;
}

export async function resetDbPaper(userId: string): Promise<SessionPayload | null> {
  try {
    const res = await fetch("/api/user/reset-paper", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    if (!res.ok) return null;
    return (await res.json()) as SessionPayload;
  } catch {
    return null;
  }
}

export async function createDbSnap(
  userId: string,
  payload: {
    id?: string;
    symbol: string;
    side: "LONG" | "SHORT";
    mode: "PAPER" | "LIVE";
    venue?: "paper" | "hyperliquid" | "lighter";
    size: number;
    notionalUsd: number;
    entryPx: number;
    slPx: number;
    tpPx: number;
    beTriggerPx: number;
    riskUsd: number;
    vibeTag: string;
    txHash?: string | null;
  }
): Promise<{ snap: DbSnapRecord; session: SessionPayload } | null> {
  try {
    const res = await fetch("/api/snaps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...payload }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { snap: DbSnapRecord; session: SessionPayload };
  } catch {
    return null;
  }
}

export async function lockDbSnapBe(
  snapId: string,
  slPx?: number
): Promise<{ snap: DbSnapRecord; session: SessionPayload } | null> {
  try {
    const res = await fetch(`/api/snaps/${encodeURIComponent(snapId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock_be", slPx }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { snap: DbSnapRecord; session: SessionPayload };
  } catch {
    return null;
  }
}

export async function closeDbSnap(
  snapId: string,
  exitPx: number,
  reason: "MANUAL" | "TP_HIT" | "SL_HIT" | "BE_RATCHET" = "MANUAL",
  opts?: {
    pnlUsdOverride?: number;
    grossPnlUsd?: number;
    feeUsd?: number;
    entryPxOverride?: number;
  }
): Promise<{ snap: DbSnapRecord; session: SessionPayload } | null> {
  try {
    const res = await fetch(`/api/snaps/${encodeURIComponent(snapId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "close",
        exitPx,
        reason,
        pnlUsdOverride: opts?.pnlUsdOverride,
        grossPnlUsd: opts?.grossPnlUsd,
        feeUsd: opts?.feeUsd,
        entryPxOverride: opts?.entryPxOverride,
      }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { snap: DbSnapRecord; session: SessionPayload };
  } catch {
    return null;
  }
}

export async function fetchCandles(
  coin: string,
  interval: "1m" | "5m" | "15m" | "1h" = "5m"
): Promise<CandleBar[]> {
  try {
    const res = await fetch(`/api/candles?coin=${encodeURIComponent(coin)}&interval=${interval}`);
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.candles) ? (json.candles as CandleBar[]) : [];
  } catch {
    return [];
  }
}

export async function fetchLeaderboard(mode: "PAPER" | "LIVE" = "PAPER"): Promise<LeaderboardResponse | null> {
  try {
    const res = await fetch(`/api/leaderboard?limit=25&mode=${mode}`);
    if (!res.ok) return null;
    return (await res.json()) as LeaderboardResponse;
  } catch {
    return null;
  }
}

export async function fetchRecentGlobalSnaps(mode: "PAPER" | "LIVE" = "PAPER"): Promise<DbSnapRecord[]> {
  try {
    const res = await fetch(`/api/snaps/recent?limit=30&mode=${mode}`);
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.snaps) ? (json.snaps as DbSnapRecord[]) : [];
  } catch {
    return [];
  }
}

export async function fetchPublicSnap(snapId: string): Promise<DbSnapRecord | null> {
  try {
    const res = await fetch(`/api/snap/${encodeURIComponent(snapId)}`);
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.snap as DbSnapRecord) || null;
  } catch {
    return null;
  }
}
