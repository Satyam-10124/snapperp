import type { ComputedScalpPlan } from "./wall-scanner";

export interface PaperPosition {
  id: string;
  symbol: string;
  side: "LONG" | "SHORT";
  size: number;
  notionalUsd: number;
  entryPx: number;
  slPx: number;
  tpPx: number;
  beTriggerPx: number;
  beLocked: boolean;
  riskUsd: number;
  vibeTag: string;
  openedAt: number;
}

export interface ClosedScalpRecord {
  id: string;
  symbol: string;
  side: "LONG" | "SHORT";
  mode: "PAPER" | "LIVE";
  size: number;
  entryPx: number;
  exitPx: number;
  pnlUsd: number;
  rMultiple: number;
  vibeTag: string;
  reason: "MANUAL" | "TP_HIT" | "SL_HIT" | "BE_RATCHET";
  closedAt: number;
  streakAfter: number;
}

export interface PaperPortfolioState {
  cashUsd: number;
  startEquity: number;
  xp: number;
  streak: number;
  bestStreak: number;
  antiTiltActive: boolean;
  openPositions: PaperPosition[];
  closedTrades: ClosedScalpRecord[];
  equityHistory: Array<{ t: number; equity: number }>;
}

const STORAGE_KEY = "snapperp_paper_v1";

export function loadPaperPortfolio(): PaperPortfolioState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PaperPortfolioState;
      if (typeof parsed.cashUsd === "number") return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const now = Date.now();
  return {
    cashUsd: 1000,
    startEquity: 1000,
    xp: 120,
    streak: 0,
    bestStreak: 0,
    antiTiltActive: false,
    openPositions: [],
    closedTrades: [],
    equityHistory: [
      { t: now - 3600_000 * 5, equity: 1000 },
      { t: now - 3600_000 * 3, equity: 1000 },
      { t: now, equity: 1000 },
    ],
  };
}

export function savePaperPortfolio(state: PaperPortfolioState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function resetPaperPortfolio(): PaperPortfolioState {
  const fresh: PaperPortfolioState = {
    cashUsd: 1000,
    startEquity: 1000,
    xp: 0,
    streak: 0,
    bestStreak: 0,
    antiTiltActive: false,
    openPositions: [],
    closedTrades: [],
    equityHistory: [{ t: Date.now(), equity: 1000 }],
  };
  savePaperPortfolio(fresh);
  return fresh;
}

export function getLevelInfo(xp: number): { level: number; tier: string; nextXp: number; progressPct: number } {
  const tiers = [
    { min: 0, tier: "Paper Cub", next: 250 },
    { min: 250, tier: "Wall Spotter", next: 700 },
    { min: 700, tier: "Scalp Sniper", next: 1500 },
    { min: 1500, tier: "Ratchet Pro", next: 3000 },
    { min: 3000, tier: "HyperWhale", next: 6000 },
  ];
  let idx = 0;
  for (let i = 0; i < tiers.length; i++) {
    if (xp >= tiers[i].min) idx = i;
  }
  const cur = tiers[idx];
  const progressPct = Math.min(100, Math.round(((xp - cur.min) / Math.max(1, cur.next - cur.min)) * 100));
  return { level: idx + 1, tier: cur.tier, nextXp: cur.next, progressPct };
}

export function openPaperScalp(state: PaperPortfolioState, plan: ComputedScalpPlan): PaperPortfolioState {
  const pos: PaperPosition = {
    id: `SP-${Date.now().toString(36).toUpperCase()}`,
    symbol: plan.market.symbol,
    side: plan.market.side,
    size: plan.size,
    notionalUsd: plan.notionalUsd,
    entryPx: plan.entryPx,
    slPx: plan.slPx,
    tpPx: plan.tpPx,
    beTriggerPx: plan.beTriggerPx,
    beLocked: false,
    riskUsd: Math.max(0.5, plan.riskUsd),
    vibeTag: plan.market.vibeTag,
    openedAt: Date.now(),
  };
  const next: PaperPortfolioState = {
    ...state,
    openPositions: [pos, ...state.openPositions],
  };
  savePaperPortfolio(next);
  return next;
}

export function closePaperScalp(
  state: PaperPortfolioState,
  posId: string,
  exitPx: number,
  reason: ClosedScalpRecord["reason"] = "MANUAL"
): { next: PaperPortfolioState; closed: ClosedScalpRecord | null } {
  const pos = state.openPositions.find((p) => p.id === posId);
  if (!pos) return { next: state, closed: null };
  const pnlUsd = Number(
    ((pos.side === "LONG" ? exitPx - pos.entryPx : pos.entryPx - exitPx) * pos.size).toFixed(2)
  );
  const isWin = pnlUsd > 0;
  const nextStreak = isWin ? state.streak + 1 : 0;
  const rMultiple = Number((pnlUsd / Math.max(0.25, pos.riskUsd)).toFixed(2));
  const xpGain = isWin ? Math.round(45 + Math.max(0, rMultiple * 30) + nextStreak * 10) : 10;

  const closed: ClosedScalpRecord = {
    id: pos.id,
    symbol: pos.symbol,
    side: pos.side,
    mode: "PAPER",
    size: pos.size,
    entryPx: pos.entryPx,
    exitPx,
    pnlUsd,
    rMultiple,
    vibeTag: pos.vibeTag,
    reason,
    closedAt: Date.now(),
    streakAfter: nextStreak,
  };

  const nextCash = Number((state.cashUsd + pnlUsd).toFixed(2));
  const next: PaperPortfolioState = {
    ...state,
    cashUsd: nextCash,
    xp: state.xp + xpGain,
    streak: nextStreak,
    bestStreak: Math.max(state.bestStreak, nextStreak),
    antiTiltActive: !isWin,
    openPositions: state.openPositions.filter((p) => p.id !== posId),
    closedTrades: [closed, ...state.closedTrades].slice(0, 100),
    equityHistory: [...state.equityHistory, { t: Date.now(), equity: nextCash }].slice(-60),
  };
  savePaperPortfolio(next);
  return { next, closed };
}

export function lockPaperBreakeven(state: PaperPortfolioState, posId: string): PaperPortfolioState {
  const next: PaperPortfolioState = {
    ...state,
    openPositions: state.openPositions.map((p) => {
      if (p.id !== posId) return p;
      const lockedSl = p.side === "LONG" ? p.entryPx * 1.0008 : p.entryPx * 0.9992;
      return { ...p, slPx: Number(lockedSl.toPrecision(5)), beLocked: true };
    }),
  };
  savePaperPortfolio(next);
  return next;
}

export function tickPaperPositions(
  state: PaperPortfolioState,
  mids: Record<string, number>
): { next: PaperPortfolioState; autoClosed: ClosedScalpRecord[] } {
  let cur = state;
  const autoClosed: ClosedScalpRecord[] = [];

  for (const pos of [...cur.openPositions]) {
    const px = mids[pos.symbol];
    if (!px) continue;
    const isLong = pos.side === "LONG";

    // Auto-ratchet SL to BE+ when price hits +0.95R
    if (!pos.beLocked && ((isLong && px >= pos.beTriggerPx) || (!isLong && px <= pos.beTriggerPx))) {
      cur = lockPaperBreakeven(cur, pos.id);
    }

    const updated = cur.openPositions.find((p) => p.id === pos.id);
    if (!updated) continue;

    if ((isLong && px >= updated.tpPx) || (!isLong && px <= updated.tpPx)) {
      const res = closePaperScalp(cur, updated.id, updated.tpPx, "TP_HIT");
      cur = res.next;
      if (res.closed) autoClosed.push(res.closed);
    } else if ((isLong && px <= updated.slPx) || (!isLong && px >= updated.slPx)) {
      const res = closePaperScalp(
        cur,
        updated.id,
        updated.slPx,
        updated.beLocked ? "BE_RATCHET" : "SL_HIT"
      );
      cur = res.next;
      if (res.closed) autoClosed.push(res.closed);
    }
  }
  return { next: cur, autoClosed };
}
