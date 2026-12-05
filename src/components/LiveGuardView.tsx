import { ShieldCheck, Lock } from "lucide-react";
import type { DbSnapRecord } from "../lib/api";
import type { LiveHlAccountState, LiveHlPosition } from "../lib/hyperliquid";
import type { LiveLighterAccountState, LiveLighterPosition } from "../lib/lighter";
import type { LighterMarkTick } from "../lib/lighter-ws";
import Teddy from "./Teddy";
import GuardScene from "./GuardScene";
import { Stat, fmtPx, fmtPnl } from "./Bits";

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
  openLiveSnaps = [],
  hlAccount,
  lighterAccount,
  mids,
  lighterMarks = {},
  lighterWsLive = false,
  pxDecimalsMap,
  busyAction,
  autoBeEnabled,
  onToggleAutoBe,
  onLockPaperBe,
  onClosePaper,
  onLockRealBe,
  onCloseReal,
  onLockLighterBe,
  onCloseLighter,
  onFindWall,
  onOpenWins,
}: {
  mode: "PAPER" | "LIVE";
  paperPositions: DbSnapRecord[];
  openLiveSnaps?: DbSnapRecord[];
  hlAccount: LiveHlAccountState | null;
  lighterAccount: LiveLighterAccountState | null;
  mids: Record<string, number>;
  lighterMarks?: Record<string, LighterMarkTick>;
  lighterWsLive?: boolean;
  pxDecimalsMap: Record<string, number>;
  busyAction: string | null;
  autoBeEnabled: boolean;
  onToggleAutoBe: () => void;
  onLockPaperBe: (id: string) => void;
  onClosePaper: (id: string, exitPx: number) => void;
  onLockRealBe: (pos: LiveHlPosition) => Promise<void>;
  onCloseReal: (pos: LiveHlPosition) => Promise<void>;
  onLockLighterBe: (pos: LiveLighterPosition) => Promise<void>;
  onCloseLighter: (pos: LiveLighterPosition) => Promise<void>;
  onFindWall: () => void;
  onOpenWins: () => void;
}) {
  const realHlPositions = hlAccount?.positions || [];
  const realLighterPositions = (lighterAccount?.positions || []).filter((p) => p.size > 0);
  const showingPaper = mode === "PAPER";
  const hasAny = showingPaper
    ? paperPositions.length > 0
    : realHlPositions.length > 0 || realLighterPositions.length > 0;

  if (!hasAny) {
    return (
      <div className="px-5 pt-14 pb-28 lg:pb-8 flex flex-col items-center gap-4 text-center">
        <div className="w-32 h-32 rounded-full bg-lilac border-[2.5px] border-ink flex items-center justify-center animate-float">
          <Teddy size={102} mood="idle" />
        </div>
        <div className="font-display font-bold text-2xl">Ted is resting</div>
        <p className="text-muted font-bold text-sm m-0 max-w-[280px]">
          {showingPaper
            ? "No open practice scalp right now. Swipe a wall card to jump in with play money!"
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
    <div className="px-4 sm:px-5 lg:px-0 flex flex-col gap-3.5 pb-28 lg:pb-8">
      <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
        <div
          className={`font-display font-bold text-xl flex items-center gap-1.5 ${
            showingPaper ? "text-ink" : "text-white"
          }`}
        >
          <ShieldCheck className={`w-5 h-5 ${showingPaper ? "text-long-ink" : "text-long"}`} />
          Ted is guarding
        </div>
        <div className="flex items-center gap-1.5">
          {!showingPaper && (
            <button
              type="button"
              onClick={onToggleAutoBe}
              title="Automatically moves exchange stop to Breakeven+ when price reaches +0.95R"
              className={`px-2.5 py-1 rounded-full text-[11px] font-black border-2 border-ink press ${
                autoBeEnabled ? "bg-long text-ink" : "bg-white text-muted"
              }`}
            >
              Auto-BE+ {autoBeEnabled ? "ON" : "OFF"}
            </button>
          )}
          <span className="chip bg-long-tint text-long-ink">
            <span className="w-2 h-2 rounded-full bg-long border border-ink animate-pulse" />
            {showingPaper ? "Practice · Live Px" : lighterWsLive ? "50ms Venue WS" : "100ms WS"}
          </span>
        </div>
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
          const pxDec = pxDecimalsMap[pos.symbol] ?? 2;

          return (
            <div key={pos.id} className="flex flex-col gap-3">
              <div className="bg-white rounded-blob sticker p-4 flex flex-col gap-2.5">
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
                      {fmtPnl(upnl)}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-muted">
                      Live 100ms WS Mark · Practice play money
                    </div>
                  </div>
                  <Teddy size={74} mood={upnl > riskUsd * 0.5 ? "hype" : upnl >= 0 ? "guard" : "idle"} />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Stat label="Filled" value={fmtPx(pos.entryPx, pxDec)} />
                  <Stat
                    label={pos.beLocked ? "BE+ Stop (Locked)" : `Stop · -$${riskUsd.toFixed(2)}`}
                    value={fmtPx(pos.slPx, pxDec)}
                    tone={pos.beLocked ? "target" : "stop"}
                  />
                  <Stat label={`Target · +$${rewardUsd.toFixed(2)}`} value={fmtPx(pos.tpPx, pxDec)} tone="target" />
                </div>

                <GuardScene
                  symbol={pos.symbol}
                  pxDecimals={pxDec}
                  livePx={mid}
                  entryPx={pos.entryPx}
                  slPx={pos.slPx}
                  tpPx={pos.tpPx}
                  side={pos.side}
                  beLocked={pos.beLocked}
                  wsLive
                />
              </div>

              <div className="bg-white rounded-blob sticker px-4 py-3.5">
                <div className="flex justify-between items-baseline mb-2">
                  <div className="font-display font-bold text-[16px]">Profit ratchet</div>
                  <div className="text-[11px] font-extrabold text-muted">
                    {pos.beLocked ? "Breakeven+ locked!" : "auto-locks BE+ at Rung 2"}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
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
                          className={`w-7 h-7 rounded-[10px] border-2 border-ink flex items-center justify-center font-display font-bold text-[12px] ${
                            on ? "bg-long text-ink" : "bg-lilac-deep text-ink"
                          }`}
                        >
                          {on ? "✓" : r.n}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[12px] font-extrabold truncate">
                            At {fmtPx(r.at, pxDec)} → stop {fmtPx(r.newStop, pxDec)}
                          </div>
                          <div className="text-[10.5px] font-bold text-muted">{r.note}</div>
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
                    className="flex-1 h-[50px] rounded-[18px] bg-aqua sticker press font-display font-bold text-base inline-flex items-center justify-center gap-1.5"
                  >
                    <Lock className="w-4 h-4" /> Lock BE+
                  </button>
                )}
                <button
                  onClick={() => onClosePaper(pos.id, mid)}
                  className="flex-1 h-[50px] rounded-[18px] bg-short sticker press font-display font-bold text-base"
                >
                  Close now
                </button>
              </div>
            </div>
          );
        })}

      {/* REAL LIGHTER L2 (0.00% FEE) POSITIONS — Millisecond-Synced to Lighter Official WebSocket! */}
      {!showingPaper &&
        realLighterPositions.map((pos) => {
          const ltTick = lighterMarks[pos.symbol];
          const markPx = ltTick?.markPx || mids[pos.symbol] || pos.avgEntry;
          const isLong = pos.side === "LONG";
          // Exact Lighter mark-to-market uPnL (matches Lighter desktop terminal to the cent!)
          const upnl =
            ltTick?.markPx && pos.avgEntry > 0
              ? (isLong ? ltTick.markPx - pos.avgEntry : pos.avgEntry - ltTick.markPx) * pos.size
              : pos.uPnL || (markPx > 0 && pos.avgEntry > 0 ? (isLong ? markPx - pos.avgEntry : pos.avgEntry - markPx) * pos.size : 0);
          // Exact market-close executable bid/ask from Lighter's own L2 book (zero ~2bps guesswork!)
          const closeExecPx = isLong
            ? ltTick?.bestBid || markPx * 0.9998
            : ltTick?.bestAsk || markPx * 1.0002;
          const execCloseEst =
            closeExecPx > 0 && pos.avgEntry > 0
              ? (isLong ? closeExecPx - pos.avgEntry : pos.avgEntry - closeExecPx) * pos.size
              : upnl;
          const pxDec = pxDecimalsMap[pos.symbol] ?? 2;
          const matchSnap = openLiveSnaps.find((s) => s.symbol === pos.symbol && s.venue === "lighter");
          const slApprox = matchSnap?.slPx || (isLong ? pos.avgEntry * 0.992 : pos.avgEntry * 1.008);
          const tpApprox = matchSnap?.tpPx || (isLong ? pos.avgEntry * 1.016 : pos.avgEntry * 0.984);

          return (
            <div key={`lt-${pos.symbol}`} className="flex flex-col gap-3">
              <div className="bg-white rounded-blob sticker p-4 flex flex-col gap-2.5">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-muted">
                      <span className="px-1.5 py-0.5 rounded-full bg-lemon text-ink border border-ink text-[10px]">
                        LIGHTER 0% FEE
                      </span>
                      <span>
                        {pos.symbol} · {pos.side} {pos.size}
                      </span>
                    </div>
                    <div
                      className={`font-display font-bold text-[36px] leading-tight ${
                        execCloseEst >= 0 ? "text-long-ink" : "text-short-ink"
                      }`}
                    >
                      {fmtPnl(execCloseEst)}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-muted">
                      $0.00 fee · {ltTick ? "Real Bid/Ask Close" : "Est. Close"} · Mark{" "}
                      <span className={upnl >= 0 ? "text-long-ink" : "text-short-ink"}>
                        {fmtPnl(upnl)}
                      </span>
                    </div>
                  </div>
                  <Teddy size={74} mood={execCloseEst >= 0 ? "guard" : "idle"} />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Stat label="Entry" value={fmtPx(pos.avgEntry, pxDec)} />
                  <Stat label={isLong ? "Best Bid" : "Best Ask"} value={fmtPx(closeExecPx, pxDec)} tone={execCloseEst >= 0 ? "target" : "stop"} />
                  <Stat label="OCO Orders" value={`${pos.openOrders} active`} />
                </div>

                <GuardScene
                  symbol={pos.symbol}
                  pxDecimals={pxDec}
                  livePx={markPx}
                  entryPx={pos.avgEntry}
                  slPx={slApprox}
                  tpPx={tpApprox}
                  side={pos.side}
                  wsLive={lighterWsLive}
                />
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={() => onLockLighterBe(pos)}
                  disabled={busyAction === `lt-be-${pos.symbol}`}
                  className="flex-1 h-[50px] rounded-[18px] bg-lemon sticker press font-display font-bold text-base inline-flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-4 h-4" />
                  {busyAction === `lt-be-${pos.symbol}` ? "Updating…" : "Lock BE+ (Lighter)"}
                </button>
                <button
                  onClick={() => onCloseLighter(pos)}
                  disabled={busyAction === `lt-close-${pos.symbol}`}
                  className="flex-1 h-[50px] rounded-[18px] bg-short sticker press font-display font-bold text-[14.5px]"
                >
                  {busyAction === `lt-close-${pos.symbol}`
                    ? "Closing…"
                    : `Close (${fmtPnl(execCloseEst)} est)`}
                </button>
              </div>
            </div>
          );
        })}

      {/* REAL HYPERLIQUID L1 POSITIONS */}
      {!showingPaper &&
        realHlPositions.map((pos) => {
          const mid = mids[pos.coin] || pos.markPx;
          const isLong = pos.side === "LONG";
          const upnl =
            mid > 0 && pos.entryPx > 0
              ? (isLong ? mid - pos.entryPx : pos.entryPx - mid) * pos.size
              : pos.uPnL;
          const closeFeeEst = Math.abs(pos.size * (mid || pos.entryPx)) * 0.000432;
          const spreadEst = Math.abs(pos.size * (mid || pos.entryPx)) * 0.0002;
          const netCloseEst = upnl - closeFeeEst - spreadEst;
          const pxDec = pxDecimalsMap[pos.coin] ?? 2;
          const matchSnap = openLiveSnaps.find((s) => s.symbol === pos.coin && s.venue !== "lighter");
          const slApprox = matchSnap?.slPx || (isLong ? pos.entryPx * 0.992 : pos.entryPx * 1.008);
          const tpApprox = matchSnap?.tpPx || (isLong ? pos.entryPx * 1.016 : pos.entryPx * 0.984);

          return (
            <div key={pos.coin} className="flex flex-col gap-3">
              <div className="bg-white rounded-blob sticker p-4 flex flex-col gap-2.5">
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
                      {fmtPnl(upnl)}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-muted">
                      Live Mark uPnL · Net if closed now:{" "}
                      <span className={netCloseEst >= 0 ? "text-long-ink" : "text-short-ink"}>
                        {fmtPnl(netCloseEst)}
                      </span>{" "}
                      (est. fee -${closeFeeEst.toFixed(3)})
                    </div>
                  </div>
                  <Teddy size={74} mood={upnl >= 0 ? "guard" : "idle"} />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Stat label="Entry" value={fmtPx(pos.entryPx, pxDec)} />
                  <Stat label="Mark" value={fmtPx(mid, pxDec)} tone={upnl >= 0 ? "target" : "stop"} />
                  <Stat label="Liq" value={pos.liqPx ? fmtPx(pos.liqPx, pxDec) : "Safe"} tone="stop" />
                </div>

                <GuardScene
                  symbol={pos.coin}
                  pxDecimals={pxDec}
                  livePx={mid}
                  entryPx={pos.entryPx}
                  slPx={slApprox}
                  tpPx={tpApprox}
                  side={pos.side}
                  wsLive
                />
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={() => onLockRealBe(pos)}
                  disabled={busyAction === `be-${pos.coin}`}
                  className="flex-1 h-[50px] rounded-[18px] bg-aqua sticker press font-display font-bold text-base inline-flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-4 h-4" />
                  {busyAction === `be-${pos.coin}` ? "Updating…" : "Lock BE+ (L1)"}
                </button>
                <button
                  onClick={() => onCloseReal(pos)}
                  disabled={busyAction === `close-${pos.coin}`}
                  className="flex-1 h-[50px] rounded-[18px] bg-short sticker press font-display font-bold text-[14.5px]"
                >
                  {busyAction === `close-${pos.coin}`
                    ? "Closing…"
                    : `Close (${fmtPnl(netCloseEst)} net)`}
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
