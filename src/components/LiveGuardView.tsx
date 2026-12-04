import { ShieldCheck, Lock } from "lucide-react";
import type { PaperPosition } from "../lib/paper-engine";
import type { LiveHlAccountState, LiveHlPosition } from "../lib/hyperliquid";
import Teddy from "./Teddy";
import { Stat, fmtPx } from "./Bits";

interface Rung {
  n: number;
  at: number;
  newStop: number;
  note: string;
  lockR: number;
}

function buildRungs(entry: number, sl: number, tp: number, isLong: boolean): Rung[] {
  const risk = Math.max(entry * 0.002, Math.abs(entry - sl));
  const dir = isLong ? 1 : -1;
  return [
    {
      n: 1,
      at: entry + dir * risk * 0.55,
      newStop: entry - dir * risk * 0.45,
      note: "Cuts risk in half",
      lockR: -0.45,
    },
    {
      n: 2,
      at: entry + dir * risk * 0.95,
      newStop: entry + dir * entry * 0.0008,
      note: "Locks Breakeven+ (free trade!)",
      lockR: 0.1,
    },
    {
      n: 3,
      at: entry + dir * risk * 1.55,
      newStop: entry + dir * risk * 0.85,
      note: "Trails stop into honey profit",
      lockR: 0.85,
    },
  ].map((r) => ({ ...r, at: isLong ? Math.min(r.at, tp) : Math.max(r.at, tp) }));
}

export default function LiveGuardView({
  mode,
  paperPositions,
  hlAccount,
  mids,
  busyAction,
  onLockPaperBe,
  onClosePaper,
  onLockRealBe,
  onCloseReal,
  onFindWall,
  onOpenWins,
}: {
  mode: "PAPER" | "LIVE";
  paperPositions: PaperPosition[];
  hlAccount: LiveHlAccountState | null;
  mids: Record<string, number>;
  busyAction: string | null;
  onLockPaperBe: (id: string) => void;
  onClosePaper: (id: string, exitPx: number) => void;
  onLockRealBe: (pos: LiveHlPosition) => Promise<void>;
  onCloseReal: (pos: LiveHlPosition) => Promise<void>;
  onFindWall: () => void;
  onOpenWins: () => void;
}) {
  const realPositions = hlAccount?.positions || [];
  const showingPaper = mode === "PAPER";
  const hasAny = showingPaper ? paperPositions.length > 0 : realPositions.length > 0;

  if (!hasAny) {
    return (
      <div className="px-5 pt-14 pb-28 flex flex-col items-center gap-4 text-center">
        <div className="w-32 h-32 rounded-full bg-lilac border-[2.5px] border-ink flex items-center justify-center animate-float">
          <Teddy size={102} mood="idle" />
        </div>
        <div className="font-display font-bold text-2xl">Ted is resting</div>
        <p className="text-muted font-bold text-sm m-0 max-w-[280px]">
          {showingPaper
            ? "No open practice scalp right now. Swipe a wall card to jump in with $1,000 play money!"
            : "No open real Hyperliquid position. Swipe a wall card to snap a 1-tap bracket!"}
        </p>
        <button
          onClick={onFindWall}
          className="h-13 py-3 px-7 rounded-[18px] bg-lemon sticker press font-display font-bold text-lg"
        >
          Find a wall
        </button>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-5 flex flex-col gap-3.5 pb-28">
      <div className="flex items-center justify-between pt-1">
        <div className="font-display font-bold text-xl flex items-center gap-1.5">
          <ShieldCheck className="w-5 h-5 text-long-ink" />
          Ted is guarding
        </div>
        <span className="chip bg-long-tint text-long-ink">
          <span className="w-2 h-2 rounded-full bg-long border border-ink animate-pulse" />
          {showingPaper ? "Practice · Live Px" : "Hyperliquid L1"}
        </span>
      </div>

      {/* PRACTICE POSITIONS */}
      {showingPaper &&
        paperPositions.map((pos) => {
          const isLong = pos.side === "LONG";
          const mid = mids[pos.symbol] || pos.entryPx;
          const upnl = (isLong ? mid - pos.entryPx : pos.entryPx - mid) * pos.size;
          const riskUsd = Math.max(0.25, Math.abs(pos.entryPx - pos.slPx) * pos.size);
          const rewardUsd = Math.abs(pos.tpPx - pos.entryPx) * pos.size;
          const rungs = buildRungs(pos.entryPx, pos.slPx, pos.tpPx, isLong);
          const reached = (r: Rung) => (isLong ? mid >= r.at : mid <= r.at);

          return (
            <div key={pos.id} className="flex flex-col gap-3">
              <div className="bg-white rounded-blob sticker p-[17px] flex flex-col gap-2.5">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="text-xs font-extrabold text-muted">
                      {pos.symbol}-PERP · {pos.side} {pos.size} · {pos.vibeTag}
                    </div>
                    <div
                      className={`font-display font-bold text-[36px] leading-tight ${
                        upnl >= 0 ? "text-long-ink" : "text-short-ink"
                      }`}
                    >
                      {upnl >= 0 ? "+" : "-"}${Math.abs(upnl).toFixed(2)}
                    </div>
                  </div>
                  <Teddy size={74} mood={upnl > riskUsd * 0.5 ? "hype" : upnl >= 0 ? "guard" : "idle"} />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Stat label="Filled" value={fmtPx(pos.entryPx)} />
                  <Stat
                    label={pos.beLocked ? "BE+ Stop 🔒" : `Stop · -$${riskUsd.toFixed(2)}`}
                    value={fmtPx(pos.slPx)}
                    tone={pos.beLocked ? "target" : "stop"}
                  />
                  <Stat label={`Target · +$${rewardUsd.toFixed(2)}`} value={fmtPx(pos.tpPx)} tone="target" />
                </div>

                <div className="flex justify-between items-center text-xs font-extrabold text-muted">
                  <span>Live mark {fmtPx(mid)}</span>
                  <span>
                    ${pos.notionalUsd.toFixed(0)} notional · {(rewardUsd / Math.max(0.25, pos.riskUsd)).toFixed(2)}R
                  </span>
                </div>
              </div>

              {/* Profit Ratchet Ladder */}
              <div className="bg-white rounded-blob sticker px-[17px] py-4">
                <div className="flex justify-between items-baseline mb-2.5">
                  <div className="font-display font-bold text-[17px]">Profit ratchet</div>
                  <div className="text-[11px] font-extrabold text-muted">
                    {pos.beLocked ? "Breakeven+ locked!" : "auto-locks BE+ at Rung 2"}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {rungs.map((r) => {
                    const on = reached(r) || (r.n === 2 && pos.beLocked);
                    const lockUsd = r.lockR * pos.riskUsd;
                    return (
                      <div
                        key={r.n}
                        className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 border-2 ${
                          on ? "bg-long-tint border-ink" : "bg-ground border-transparent"
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-[10px] border-2 border-ink flex items-center justify-center font-display font-bold text-[13px] ${
                            on ? "bg-long text-ink" : "bg-lilac-deep text-ink"
                          }`}
                        >
                          {on ? "✓" : r.n}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[12.5px] font-extrabold truncate">
                            At {fmtPx(r.at)} → stop {fmtPx(r.newStop)}
                          </div>
                          <div className="text-[11px] font-bold text-muted">{r.note}</div>
                        </div>
                        <span
                          className={`font-display font-semibold text-sm shrink-0 ${
                            lockUsd < 0 ? "text-short-ink" : "text-long-ink"
                          }`}
                        >
                          {lockUsd < 0 ? "-" : "+"}${Math.abs(lockUsd).toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2.5">
                {!pos.beLocked && (
                  <button
                    onClick={() => onLockPaperBe(pos.id)}
                    className="flex-1 h-[52px] rounded-[18px] bg-aqua sticker press font-display font-bold text-base inline-flex items-center justify-center gap-1.5"
                  >
                    <Lock className="w-4 h-4" /> Lock BE+
                  </button>
                )}
                <button
                  onClick={() => onClosePaper(pos.id, mid)}
                  className="flex-1 h-[52px] rounded-[18px] bg-short sticker press font-display font-bold text-base"
                >
                  Close now
                </button>
              </div>
            </div>
          );
        })}

      {/* REAL HYPERLIQUID L1 POSITIONS */}
      {!showingPaper &&
        realPositions.map((pos) => {
          const mid = mids[pos.coin] || pos.markPx;
          const upnl = pos.uPnL;
          const isLong = pos.side === "LONG";
          const notional = pos.size * mid;
          const slApprox = isLong ? pos.entryPx * 0.992 : pos.entryPx * 1.008;
          const tpApprox = isLong ? pos.entryPx * 1.016 : pos.entryPx * 0.984;
          const rungs = buildRungs(pos.entryPx, slApprox, tpApprox, isLong);
          const reached = (r: Rung) => (isLong ? mid >= r.at : mid <= r.at);
          const estRisk = Math.abs(pos.entryPx - slApprox) * pos.size;

          return (
            <div key={pos.coin} className="flex flex-col gap-3">
              <div className="bg-white rounded-blob sticker p-[17px] flex flex-col gap-2.5">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="text-xs font-extrabold text-muted">
                      {pos.coin}-PERP · {pos.side} {pos.size} · {pos.leverage}×
                    </div>
                    <div
                      className={`font-display font-bold text-[36px] leading-tight ${
                        upnl >= 0 ? "text-long-ink" : "text-short-ink"
                      }`}
                    >
                      {upnl >= 0 ? "+" : "-"}${Math.abs(upnl).toFixed(2)}
                    </div>
                  </div>
                  <Teddy size={74} mood={upnl >= 0 ? "guard" : "idle"} />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Stat label="Entry" value={fmtPx(pos.entryPx)} />
                  <Stat label="Mark" value={fmtPx(mid)} tone={upnl >= 0 ? "target" : "stop"} />
                  <Stat label="Liq" value={pos.liqPx ? fmtPx(pos.liqPx) : "Safe"} tone="stop" />
                </div>

                <div className="text-xs font-extrabold text-muted">
                  Notional ${notional.toFixed(2)} · {hlAccount?.openOrdersCount || 0} resting L1 trigger orders
                </div>
              </div>

              <div className="bg-white rounded-blob sticker px-[17px] py-4">
                <div className="flex justify-between items-baseline mb-2">
                  <div className="font-display font-bold text-[17px]">Profit ratchet guide</div>
                  <div className="text-[11px] font-extrabold text-muted">1-tap L1 stop update</div>
                </div>
                <div className="flex flex-col gap-2">
                  {rungs.map((r) => {
                    const on = reached(r);
                    const lockUsd = r.lockR * estRisk;
                    return (
                      <div
                        key={r.n}
                        className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 border-2 ${
                          on ? "bg-long-tint border-ink" : "bg-ground border-transparent"
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-[10px] border-2 border-ink flex items-center justify-center font-display font-bold text-[13px] ${
                            on ? "bg-long" : "bg-lilac-deep"
                          }`}
                        >
                          {on ? "✓" : r.n}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[12.5px] font-extrabold truncate">
                            At {fmtPx(r.at)} → stop {fmtPx(r.newStop)}
                          </div>
                          <div className="text-[11px] font-bold text-muted">{r.note}</div>
                        </div>
                        <span
                          className={`font-display font-semibold text-sm ${
                            lockUsd < 0 ? "text-short-ink" : "text-long-ink"
                          }`}
                        >
                          {lockUsd < 0 ? "-" : "+"}${Math.abs(lockUsd).toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={() => onLockRealBe(pos)}
                  disabled={busyAction === `be-${pos.coin}`}
                  className="flex-1 h-[52px] rounded-[18px] bg-aqua sticker press font-display font-bold text-base inline-flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-4 h-4" />
                  {busyAction === `be-${pos.coin}` ? "Updating…" : "Lock BE+ (L1)"}
                </button>
                <button
                  onClick={() => onCloseReal(pos)}
                  disabled={busyAction === `close-${pos.coin}`}
                  className="flex-1 h-[52px] rounded-[18px] bg-short sticker press font-display font-bold text-base"
                >
                  {busyAction === `close-${pos.coin}` ? "Closing…" : "Close now"}
                </button>
              </div>
            </div>
          );
        })}

      {!showingPaper && hlAccount && (
        <div className="bg-ice rounded-[20px] border-2 border-ink px-4 py-3 text-[13px] font-extrabold flex justify-between">
          <span>HL Account ${hlAccount.accountValue.toFixed(2)}</span>
          <span>Free ${hlAccount.withdrawable.toFixed(2)}</span>
        </div>
      )}

      <button
        onClick={onOpenWins}
        className="h-[48px] rounded-[18px] bg-lemon sticker press font-display font-bold text-base"
      >
        View my win receipts
      </button>
    </div>
  );
}
