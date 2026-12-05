import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Wallet,
  Zap,
  ArrowDownToLine,
  ArrowUpFromLine,
  ExternalLink,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  Pencil,
  Check,
  Users,
  LogOut,
  ArrowRightLeft,
  KeyRound,
  Trash2,
  Lock,
  Gift,
} from "lucide-react";
import { getLevelInfo } from "../lib/paper-engine";
import type { DbSnapRecord, DbUserProfile } from "../lib/api";
import {
  BUILDER_FEE_BPS,
  DEFAULT_REFERRAL_CODE,
  LIGHTER_REF_URL,
  type LiveHlAccountState,
} from "../lib/hyperliquid";
import type { LighterCredentials, LiveLighterAccountState } from "../lib/lighter";
import type { UserChainBalances } from "../lib/funds";
import Teddy from "./Teddy";
import HoneyPots from "./HoneyPots";
import { shortAddr, fmtPnl } from "./Bits";

const UNLOCK_WINS = 3;

export default function WalletPlayView({
  mode,
  setMode,
  isSponsored = false,
  sponsoredLabel,
  user,
  openPaperSnaps,
  mids,
  closedSnaps,
  walletAddress,
  walletName,
  hlAccount,
  lighterAccount,
  lighterCreds,
  chainBalances,
  busyAction,
  onSaveHandle,
  onOpenConnectModal,
  onDisconnectWallet,
  onActivateLighterOneTap,
  onSaveLighterCreds,
  onClearLighterCreds,
  onEnableOneTap,
  onTransferSpotToPerp,
  onBindReferral,
  onDepositRelay,
  onDepositHlArb,
  onWithdrawHl,
  onWithdrawHlRelay,
  onWithdrawLighterRelay,
  onRefreshBalances,
  onResetPaper,
  onGoCards,
  onOpenAccess,
}: {
  mode: "PAPER" | "LIVE";
  setMode: (m: "PAPER" | "LIVE") => void;
  isSponsored?: boolean;
  sponsoredLabel?: string;
  user: DbUserProfile | null;
  openPaperSnaps: DbSnapRecord[];
  mids: Record<string, number>;
  closedSnaps: DbSnapRecord[];
  walletAddress: string | null;
  walletName: string | null;
  hlAccount: LiveHlAccountState | null;
  lighterAccount: LiveLighterAccountState | null;
  lighterCreds: LighterCredentials | null;
  chainBalances: UserChainBalances | null;
  busyAction: string | null;
  onSaveHandle: (newHandle: string) => Promise<void>;
  onOpenConnectModal: () => void;
  onDisconnectWallet: () => Promise<void>;
  onActivateLighterOneTap: () => Promise<void>;
  onSaveLighterCreds: (creds: LighterCredentials) => void;
  onClearLighterCreds: () => void;
  onEnableOneTap: () => Promise<void>;
  onTransferSpotToPerp: (amountUsd: number) => Promise<void>;
  onBindReferral: () => Promise<void>;
  onDepositRelay: (chain: "base" | "arbitrum", amountUsd: number, dest: "lighter" | "hyperliquid") => Promise<void>;
  onDepositHlArb: (amountUsd: number) => Promise<void>;
  onWithdrawHl: (amountUsd: number) => Promise<void>;
  onWithdrawHlRelay: (amountUsd: number, destChain: "base" | "arbitrum") => Promise<void>;
  onWithdrawLighterRelay: (amountUsd: number, destChain: "base" | "arbitrum") => Promise<void>;
  onRefreshBalances: () => Promise<void>;
  onResetPaper: () => void;
  onGoCards: () => void;
  onOpenAccess?: (sec: "king" | "bonus") => void;
}) {
  const [fundTab, setFundTab] = useState<"deposit" | "withdraw">("deposit");
  const [destVenue, setDestVenue] = useState<"lighter" | "hyperliquid">("lighter");
  const [withdrawVenue, setWithdrawVenue] = useState<"hyperliquid" | "lighter">("hyperliquid");
  const [withdrawChain, setWithdrawChain] = useState<"base" | "arbitrum">("base");
  const [sourceChain, setSourceChain] = useState<"base" | "arbitrum">("base");
  const [amountStr, setAmountStr] = useState("5");
  const [editingHandle, setEditingHandle] = useState(false);
  const [handleDraft, setHandleDraft] = useState(user?.handle || "");

  // Lighter 0%-fee trading-only API key setup form (strictly browser localStorage!)
  const [showLighterKeyForm, setShowLighterKeyForm] = useState(false);
  const [ltAccIdxDraft, setLtAccIdxDraft] = useState(
    String(lighterCreds?.accountIndex || lighterAccount?.accountIndex || "")
  );
  const [ltKeyIdxDraft, setLtKeyIdxDraft] = useState(String(lighterCreds?.apiKeyIndex || "3"));
  const [ltPkDraft, setLtPkDraft] = useState("");

  useEffect(() => {
    if (user?.handle && !editingHandle) setHandleDraft(user.handle);
  }, [user?.handle, editingHandle]);

  useEffect(() => {
    if (lighterAccount?.accountIndex && !ltAccIdxDraft) {
      setLtAccIdxDraft(String(lighterAccount.accountIndex));
    }
  }, [lighterAccount?.accountIndex, ltAccIdxDraft]);

  const xp = user?.xp ?? 120;
  const paperCash = user?.paperCash ?? 1000;
  const bestStreak = user?.bestStreak ?? 0;
  const level = getLevelInfo(xp);

  // Strictly isolated real-math metrics by mode!
  const modeSnaps = closedSnaps.filter((t) => t.mode === mode);
  const modeWins = modeSnaps.filter((t) => t.pnlUsd > 0);
  const modeLosses = modeSnaps.filter((t) => t.pnlUsd <= 0);
  const grossWinsUsd = modeWins.reduce((a, t) => a + t.pnlUsd, 0);
  const grossLossUsd = Math.abs(modeLosses.reduce((a, t) => a + t.pnlUsd, 0));
  const profitFactor =
    grossLossUsd > 0 ? (grossWinsUsd / grossLossUsd).toFixed(2) : grossWinsUsd > 0 ? "∞" : "0.00";
  const avgR = modeSnaps.length
    ? (modeSnaps.reduce((a, t) => a + (t.rMultiple || 0), 0) / modeSnaps.length).toFixed(2)
    : "0.00";
  const winRatePct = modeSnaps.length ? Math.round((modeWins.length / modeSnaps.length) * 100) : 0;

  // Real-time live paper equity = cash + live open uPnL (computed from real live 2s mids!)
  const paperOpenUpnl = openPaperSnaps.reduce((sum, p) => {
    const px = mids[p.symbol] || p.entryPx;
    return sum + (p.side === "LONG" ? px - p.entryPx : p.entryPx - px) * p.size;
  }, 0);
  const paperMarginUsed = openPaperSnaps.reduce((sum, p) => sum + p.notionalUsd / 10, 0);
  const paperLiveEquity = paperCash + paperOpenUpnl;
  const paperFreeMargin = Math.max(0, paperLiveEquity - paperMarginUsed);

  const recent3 = modeSnaps.slice(0, UNLOCK_WINS);
  const parsedAmount = Number(amountStr) || 0;

  const statsVol = mode === "LIVE" ? user?.liveStats?.volumeUsd ?? 0 : user?.paperStats?.volumeUsd ?? 0;
  const statsPnl = mode === "LIVE" ? user?.liveStats?.grossPnlUsd ?? 0 : user?.paperStats?.pnlUsd ?? 0;

  async function submitHandle() {
    if (!handleDraft.trim()) return;
    try {
      await onSaveHandle(handleDraft.trim());
      setEditingHandle(false);
    } catch {
      // handled
    }
  }

  function submitLighterCreds() {
    try {
      onSaveLighterCreds({
        accountIndex: Number(ltAccIdxDraft),
        apiKeyIndex: Number(ltKeyIdxDraft),
        apiPrivateKey: ltPkDraft,
      });
      setLtPkDraft("");
      setShowLighterKeyForm(false);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Invalid Lighter key");
    }
  }

  async function handleDeposit() {
    if (!walletAddress) {
      toast("Login / Connect your wallet first!");
      onOpenConnectModal();
      return;
    }
    if (destVenue === "hyperliquid" && sourceChain === "arbitrum" && parsedAmount >= 5) {
      return onDepositHlArb(parsedAmount);
    }
    return onDepositRelay(sourceChain, parsedAmount, destVenue);
  }

  async function handleWithdraw() {
    if (!walletAddress) {
      onOpenConnectModal();
      return;
    }
    if (withdrawVenue === "lighter") {
      return onWithdrawLighterRelay(parsedAmount, withdrawChain);
    }
    return onWithdrawHlRelay(parsedAmount, withdrawChain);
  }

  const practiceWinsCount = user?.paperStats?.wins ?? closedSnaps.filter((t) => t.mode === "PAPER" && t.pnlUsd > 0).length;

  return (
    <div className="px-4 sm:px-5 lg:px-0 pb-28 lg:pb-8 flex flex-col items-center gap-3.5 pt-1">
      {/* Visual 4-Pot Den + Practice-to-Funded Ladder (3 wins -> $5 Bonus, 5 wins -> Priority /king Seat) */}
      <HoneyPots
        user={user}
        practiceWinsCount={practiceWinsCount}
        hlUsd={hlAccount?.accountValue ?? 0}
        lighterUsd={lighterAccount?.collateral ?? chainBalances?.lighterCollateral ?? 0}
        walletUsd={(chainBalances?.baseUsdc ?? 0) + (chainBalances?.arbUsdc ?? 0)}
        connected={Boolean(walletAddress)}
        isSponsored={isSponsored}
        onConnect={onOpenConnectModal}
        onGoCards={onGoCards}
        onOpenAccess={onOpenAccess}
      />

      {/* Mode-Isolated Profile Card */}
      <div className="w-full bg-white rounded-[26px] sticker p-4 flex flex-col items-center gap-3 mt-1">
        <div className="flex items-center gap-3 w-full">
          <div
            className={`w-16 h-16 rounded-full border-2 border-ink flex items-center justify-center shrink-0 ${
              mode === "LIVE" ? "bg-long-tint" : "bg-lilac"
            }`}
          >
            <Teddy size={54} mood={mode === "LIVE" ? "rich" : "happy"} />
          </div>
          <div className="flex-1 min-w-0">
            {editingHandle ? (
              <div className="flex items-center gap-1.5">
                <input
                  value={handleDraft}
                  onChange={(e) => setHandleDraft(e.target.value)}
                  maxLength={22}
                  className="h-8 px-2.5 rounded-xl border-2 border-ink bg-ground font-bold text-sm w-full min-w-0"
                  placeholder="Trader handle"
                />
                <button
                  onClick={submitHandle}
                  className="w-8 h-8 rounded-xl bg-long border-2 border-ink flex items-center justify-center shrink-0 press"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-[19px] leading-tight truncate">
                  {user?.handle || "Paper Cub"}
                </span>
                <button
                  onClick={() => setEditingHandle(true)}
                  title="Edit leaderboard handle"
                  className="w-6 h-6 rounded-full bg-ground border border-ink/40 flex items-center justify-center hover:bg-lemon shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="text-[11.5px] font-extrabold text-muted">
              {mode === "LIVE" ? (isSponsored ? "SPONSORED TEAM DESK" : "REAL MONEY DESK") : `Lv.${level.level} ${level.tier}`} · {xp.toLocaleString()} XP · Best Streak {bestStreak}
            </div>
            <div className="h-2.5 mt-1.5 rounded-full bg-ground border border-ink overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${mode === "LIVE" ? "bg-long" : "bg-lemon"}`}
                style={{ width: `${level.progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Mode-Isolated Stats Strip */}
        <div className="w-full grid grid-cols-3 gap-1.5 text-center">
          <div className="bg-ground rounded-xl py-1.5 px-2 border border-ink/15">
            <div className="text-[10px] font-extrabold text-muted">
              {mode === "LIVE" ? "Real Vol" : "Practice Vol"}
            </div>
            <div className="font-display font-bold text-xs">${Math.round(statsVol).toLocaleString()}</div>
          </div>
          <div className="bg-ground rounded-xl py-1.5 px-2 border border-ink/15">
            <div className="text-[10px] font-extrabold text-muted">
              {mode === "LIVE" ? "Real PnL" : "Practice PnL"}
            </div>
            <div
              className={`font-display font-bold text-xs ${
                statsPnl >= 0 ? "text-long-ink" : "text-short-ink"
              }`}
            >
              {fmtPnl(statsPnl)}
            </div>
          </div>
          <div className="bg-ground rounded-xl py-1.5 px-2 border border-ink/15">
            <div className="text-[10px] font-extrabold text-muted inline-flex items-center gap-0.5">
              <Users className="w-2.5 h-2.5" /> Invites
            </div>
            <div className="font-display font-bold text-xs">{user?.referralCount ?? 0}</div>
          </div>
        </div>
      </div>

      {/* ================================================================ */}
      {/* PRACTICE MODE VIEW (REAL LIVE PRICES, REAL DESK STATS, ZERO RISK) */}
      {/* ================================================================ */}
      {mode === "PAPER" && (
        <>
          {/* Real-Math Paper Desk Account Summary */}
          <div className="w-full bg-white rounded-[24px] sticker p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <div className="font-display font-bold text-[17px]">Real-Time Paper Desk</div>
              <span className="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-aqua border border-ink">
                LIVE EXCHANGE PX
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-ground rounded-2xl p-2.5 border-2 border-ink/15">
                <div className="text-[10px] font-extrabold text-muted">Live Equity</div>
                <div className="font-display font-bold text-lg">${paperLiveEquity.toFixed(2)}</div>
                <div className={`text-[10.5px] font-extrabold ${paperOpenUpnl >= 0 ? "text-long-ink" : "text-short-ink"}`}>
                  Open uPnL {fmtPnl(paperOpenUpnl)}
                </div>
              </div>
              <div className="bg-ground rounded-2xl p-2.5 border-2 border-ink/15">
                <div className="text-[10px] font-extrabold text-muted">Free / Used Margin</div>
                <div className="font-display font-bold text-lg">${paperFreeMargin.toFixed(2)}</div>
                <div className="text-[10.5px] font-bold text-muted">
                  Used ${paperMarginUsed.toFixed(2)} ({openPaperSnaps.length} open)
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-long-tint/50 rounded-xl py-1.5 px-2 border border-ink/15">
                <div className="text-[10px] font-extrabold text-muted">Win Rate</div>
                <div className="font-display font-bold text-sm">{winRatePct}%</div>
              </div>
              <div className="bg-ice/60 rounded-xl py-1.5 px-2 border border-ink/15">
                <div className="text-[10px] font-extrabold text-muted">Profit Factor</div>
                <div className="font-display font-bold text-sm">{profitFactor}</div>
              </div>
              <div className="bg-lilac/60 rounded-xl py-1.5 px-2 border border-ink/15">
                <div className="text-[10px] font-extrabold text-muted">Avg R</div>
                <div className="font-display font-bold text-sm">{Number(avgR) >= 0 ? `+${avgR}R` : `${avgR}R`}</div>
              </div>
            </div>
          </div>

          <div className="w-full bg-white rounded-[24px] sticker px-4 py-4">
            <div className="flex justify-between items-center mb-2">
              <div className="font-display font-bold text-[17px]">Practice 3-Win Challenge</div>
              <div className="text-xs font-extrabold text-muted">
                {Math.min(modeWins.length, UNLOCK_WINS)} / {UNLOCK_WINS} wins
              </div>
            </div>
            <div className="flex gap-2">
              {Array.from({ length: UNLOCK_WINS }).map((_, i) => {
                const t = recent3[i];
                if (!t) {
                  return (
                    <div
                      key={i}
                      className="flex-1 h-[54px] rounded-2xl border-2 border-dashed border-[#A89FD6] flex items-center justify-center text-xs font-extrabold text-muted"
                    >
                      next card
                    </div>
                  );
                }
                const win = t.pnlUsd > 0;
                return (
                  <div
                    key={t.id}
                    className={`flex-1 h-[54px] rounded-2xl border-2 border-ink flex flex-col items-center justify-center ${
                      win ? "bg-long-tint text-long-ink" : "bg-short-tint text-short-ink"
                    }`}
                  >
                    <span className="font-display font-bold leading-none">{win ? "✓" : "×"}</span>
                    <span className="text-[11px] font-extrabold">
                      {t.symbol} {fmtPnl(t.pnlUsd)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-muted mt-3">
              <span>Play balance ${paperCash.toFixed(2)}</span>
              <div className="flex items-center gap-3">
                <button onClick={onResetPaper} className="inline-flex items-center gap-1 underline text-muted">
                  <RotateCcw className="w-3 h-3" /> Reset $1k
                </button>
                <button onClick={onGoCards} className="underline text-ink font-extrabold">
                  Play cards →
                </button>
              </div>
            </div>
          </div>

          <div className="w-full bg-ink text-white rounded-[24px] sticker p-4 flex flex-col gap-2.5">
            <div className="font-display font-bold text-lg text-lemon">Ready for Real Money?</div>
            <p className="text-xs font-bold text-[#D7D0F5] m-0">
              Switch to the isolated <strong>Real Money Desk</strong> to trade with <strong>0.00% fees on Lighter L2</strong> or 1-Tap on Hyperliquid Unified!
            </p>
            <button
              onClick={() => setMode("LIVE")}
              className="h-12 rounded-[16px] bg-long text-ink border-2 border-black font-display font-bold text-base press"
            >
              Switch to Real Money Desk →
            </button>
          </div>
          {onOpenAccess && (
            <div className="w-full bg-white rounded-[24px] sticker p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display font-bold text-sm flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-long-ink" /> Team Access &amp; $5 Bonus Codes
                </div>
                <div className="text-[11px] font-bold text-muted">
                  Redeem a /king team code or claim a /bonus onboarding reward.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenAccess("bonus")}
                className="shrink-0 h-9 px-3 rounded-[12px] bg-lemon border-2 border-ink font-display font-bold text-xs press"
              >
                Open
              </button>
            </div>
          )}
        </>
      )}

      {/* ================================================================ */}
      {/* REAL MONEY MODE VIEW (100% REAL ACCOUNTS — LIGHTER 0% FEE + HL!) */}
      {/* ================================================================ */}
      {mode === "LIVE" && (
        <>
          {/* Connected Wallet + 4-Venue Live Balances */}
          <div className="w-full bg-white rounded-[24px] sticker p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-display font-bold text-[17px] flex items-center gap-1.5">
                <Wallet className="w-4 h-4" /> Real Accounts
              </div>
              {walletAddress ? (
                <div className="flex items-center gap-1.5">
                  <span className="chip bg-aqua font-mono text-[10.5px]">
                    {walletName ? `${walletName} · ` : ""}
                    {shortAddr(walletAddress)}
                  </span>
                  <button
                    onClick={onRefreshBalances}
                    className="w-7 h-7 rounded-full border-2 border-ink bg-ground flex items-center justify-center press"
                    title="Refresh balances"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onDisconnectWallet}
                    className="w-7 h-7 rounded-full border-2 border-ink bg-short-tint text-short-ink flex items-center justify-center press"
                    title="Disconnect"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <span className="text-[11px] font-extrabold text-muted">Privy · Phone · Wallet</span>
              )}
            </div>

            {!walletAddress ? (
              <button
                onClick={onOpenConnectModal}
                disabled={busyAction === "connect"}
                className="h-13 py-3 rounded-[18px] bg-lemon sticker press font-display font-bold text-base inline-flex items-center justify-center gap-2"
              >
                <Wallet className="w-4 h-4" />
                {busyAction === "connect" ? "Connecting…" : "1-Tap Phone Login (Privy / Wallet)"}
              </button>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {/* LIGHTER L2 0% FEE CARD */}
                  <div className="bg-long-tint/75 rounded-2xl p-2.5 border-2 border-ink">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10.5px] font-black text-long-ink">Lighter L2</span>
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-lemon border border-ink">
                        0% FEE
                      </span>
                    </div>
                    <div className="font-display font-bold text-lg">
                      ${(lighterAccount?.collateral ?? chainBalances?.lighterCollateral ?? 0).toFixed(2)}
                    </div>
                    <div className="text-[10.5px] font-bold text-long-ink">
                      {lighterAccount?.found
                        ? `#${lighterAccount.accountIndex} · Free $${lighterAccount.available.toFixed(2)}`
                        : "Not funded yet"}
                    </div>
                  </div>

                  {/* HYPERLIQUID UNIFIED CARD */}
                  <div className="bg-ground rounded-2xl p-2.5 border-2 border-ink/20">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10.5px] font-extrabold text-muted">
                        HL {hlAccount?.isUnified ? "Unified" : "Perps"}
                      </span>
                      {hlAccount?.isUnified && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-aqua border border-ink">
                          UNIFIED
                        </span>
                      )}
                    </div>
                    <div className="font-display font-bold text-lg">
                      ${(hlAccount?.accountValue ?? 0).toFixed(2)}
                    </div>
                    <div className="text-[10.5px] font-bold text-muted">
                      Free ${(hlAccount?.withdrawable ?? 0).toFixed(2)}
                    </div>
                  </div>

                  <div className="bg-ice/60 rounded-2xl p-2.5 border-2 border-ink/15">
                    <div className="text-[10.5px] font-extrabold text-muted">Base USDC</div>
                    <div className="font-display font-bold text-base">
                      ${(chainBalances?.baseUsdc ?? 0).toFixed(2)}
                    </div>
                  </div>

                  <div className="bg-lilac/60 rounded-2xl p-2.5 border-2 border-ink/15">
                    <div className="text-[10.5px] font-extrabold text-muted">Arbitrum USDC</div>
                    <div className="font-display font-bold text-base">
                      ${(chainBalances?.arbUsdc ?? 0).toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* LIGHTER 0.00% FEE TRADING-ONLY KEY SETUP */}
                <div className="bg-long-tint/40 rounded-2xl border-2 border-ink p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-black text-long-ink flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5" />
                      Lighter 0.00%-Fee Scalping
                    </div>
                    {lighterCreds ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-long border border-ink">
                          Armed #{lighterCreds.accountIndex} (Key {lighterCreds.apiKeyIndex})
                        </span>
                        <button
                          onClick={onClearLighterCreds}
                          title="Remove browser-local Lighter key"
                          className="w-6 h-6 rounded-full bg-white border border-ink flex items-center justify-center"
                        >
                          <Trash2 className="w-3 h-3 text-short-ink" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => void onActivateLighterOneTap()}
                          disabled={busyAction === "lt-onetap"}
                          className="text-[11px] font-black px-2.5 py-1 rounded-full bg-lemon border border-ink press"
                        >
                          {busyAction === "lt-onetap" ? "Signing…" : "1-Tap Enable"}
                        </button>
                        <button
                          onClick={() => setShowLighterKeyForm((v) => !v)}
                          className="text-[10.5px] font-bold px-2 py-1 rounded-full bg-white border border-ink/50 text-muted press"
                        >
                          {showLighterKeyForm ? "Hide" : "Manual"}
                        </button>
                      </div>
                    )}
                  </div>

                  {!lighterCreds && !showLighterKeyForm && (
                    <div className="text-[11px] font-bold text-ink/80 leading-snug">
                      No copy-paste needed. Tap <strong>1-Tap Enable</strong> to sign one official Lighter{" "}
                      <code className="font-mono text-[10px]">ChangePubKey</code> message — creates a browser-only
                      trading key (index 42, <strong>cannot withdraw</strong>) for <strong>0.00% fee</strong> trading.
                    </div>
                  )}

                  {showLighterKeyForm && !lighterCreds && (
                    <div className="flex flex-col gap-2 pt-1">
                      <p className="text-[10.5px] font-bold text-muted m-0 leading-snug">
                        Create a <strong>trading-only API key (index 3–254)</strong> on{" "}
                        <a
                          href="https://app.lighter.xyz/apikeys"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline text-ink"
                        >
                          app.lighter.xyz/apikeys
                        </a>
                        . Stored ONLY in your browser — can trade, <strong>cannot withdraw</strong>.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={ltAccIdxDraft}
                          onChange={(e) => setLtAccIdxDraft(e.target.value)}
                          placeholder="Account Index (e.g. 774561)"
                          className="h-9 px-2.5 rounded-xl border-2 border-ink bg-white font-mono text-xs"
                        />
                        <input
                          type="number"
                          min={3}
                          max={254}
                          value={ltKeyIdxDraft}
                          onChange={(e) => setLtKeyIdxDraft(e.target.value)}
                          placeholder="Key Index (3–254)"
                          className="h-9 px-2.5 rounded-xl border-2 border-ink bg-white font-mono text-xs"
                        />
                      </div>
                      <input
                        type="password"
                        value={ltPkDraft}
                        onChange={(e) => setLtPkDraft(e.target.value)}
                        placeholder="Lighter Trading-Only API Key Hex"
                        className="h-9 px-2.5 rounded-xl border-2 border-ink bg-white font-mono text-xs"
                      />
                      <button
                        onClick={submitLighterCreds}
                        className="h-10 rounded-xl bg-long border-2 border-ink font-display font-bold text-sm press"
                      >
                        Save Trading Key (Browser Only)
                      </button>
                    </div>
                  )}
                </div>

                {/* Classic Spot->Perp Helper if non-unified HL */}
                {hlAccount && !hlAccount.isUnified && hlAccount.spotUsdcAvailable >= 0.5 && (
                  <button
                    onClick={() => onTransferSpotToPerp(hlAccount.spotUsdcAvailable)}
                    disabled={busyAction === "spot2perp"}
                    className="h-10 rounded-[14px] bg-ice border-2 border-ink text-xs font-extrabold press inline-flex items-center justify-center gap-1.5"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    {busyAction === "spot2perp"
                      ? "Moving USDC…"
                      : `Move $${hlAccount.spotUsdcAvailable.toFixed(2)} Spot USDC → Perps Margin`}
                  </button>
                )}

                {/* Hyperliquid 1-Tap Session Agent */}
                <div className="flex flex-col gap-2">
                  {hlAccount?.oneTapEnabled && hlAccount?.builderApproved ? (
                    <div className="bg-aqua/60 rounded-2xl border-2 border-ink px-3 py-2 flex items-center justify-between text-xs font-extrabold">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-long-ink" /> HL 1-Tap Armed
                      </span>
                      <button onClick={onGoCards} className="underline text-ink">
                        Scalp now →
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={onEnableOneTap}
                      disabled={busyAction === "onetap"}
                      className="h-11 rounded-[15px] bg-lemon sticker-sm press font-display font-bold text-sm inline-flex items-center justify-center gap-1.5"
                    >
                      <Zap className="w-4 h-4" />
                      {busyAction === "onetap"
                        ? "Confirm in wallet…"
                        : hlAccount?.onChainAgentActive
                          ? "Sync HL 1-Tap Key on This Device"
                          : "Enable Hyperliquid 1-Tap Agent"}
                    </button>
                  )}

                  <button
                    onClick={onBindReferral}
                    disabled={busyAction === "ref"}
                    className="h-9 rounded-[13px] bg-ground border-2 border-ink text-[11.5px] font-extrabold press"
                  >
                    {busyAction === "ref"
                      ? "Binding…"
                      : `Bind HL Referral (${DEFAULT_REFERRAL_CODE}) for 4% Fee Discount`}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Real Non-Custodial Deposit & Withdraw Drawer (STRICTLY BLOCKED in Sponsored /king Mode) */}
          {isSponsored ? (
            <div className="w-full bg-ink text-white rounded-[24px] sticker p-4 flex flex-col gap-2">
              <div className="font-display font-bold text-base flex items-center gap-2 text-lemon">
                <Lock className="w-4 h-4" /> Sponsored Team Account · Withdrawals Disabled
              </div>
              <p className="text-xs font-bold text-white/80 m-0 leading-relaxed">
                You are trading on <strong>{sponsoredLabel || "Sponsored Slot"}</strong> funded by the
                SnapPerp team vault. Withdrawals and external transfers are disabled; all sub-account
                custody remains with the admin vault.
              </p>
              {onOpenAccess && (
                <button
                  type="button"
                  onClick={() => onOpenAccess("king")}
                  className="self-start h-9 px-3.5 rounded-xl bg-white text-ink font-display font-bold text-xs press mt-1"
                >
                  Manage Sponsored Session
                </button>
              )}
            </div>
          ) : (
            <div className="w-full bg-white rounded-[24px] sticker p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="font-display font-bold text-[17px]">Deposit &amp; Withdraw</div>
                <div className="flex gap-1 bg-ground p-1 rounded-full border-2 border-ink">
                  <button
                    onClick={() => setFundTab("deposit")}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                      fundTab === "deposit" ? "bg-lemon border border-ink" : "text-muted"
                    }`}
                  >
                    Deposit
                  </button>
                  <button
                    onClick={() => setFundTab("withdraw")}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                      fundTab === "withdraw" ? "bg-aqua border border-ink" : "text-muted"
                    }`}
                  >
                    Withdraw
                  </button>
                </div>
              </div>

              {fundTab === "deposit" ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setDestVenue("lighter")}
                      className={`p-2.5 rounded-2xl border-2 text-left press ${
                        destVenue === "lighter" ? "bg-long-tint border-ink" : "bg-ground border-ink/20"
                      }`}
                    >
                      <div className="font-display font-bold text-sm">Lighter L2</div>
                      <div className="text-[11px] font-extrabold text-long-ink">0% trade fee · ~$0.02</div>
                    </button>
                    <button
                      onClick={() => setDestVenue("hyperliquid")}
                      className={`p-2.5 rounded-2xl border-2 text-left press ${
                        destVenue === "hyperliquid" ? "bg-aqua border-ink" : "bg-ground border-ink/20"
                      }`}
                    >
                      <div className="font-display font-bold text-sm">Hyperliquid</div>
                      <div className="text-[11px] font-extrabold text-ink">Unified Perps L1</div>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                    <div className="flex items-center gap-2">
                      <span className="text-muted">From:</span>
                      {(["base", "arbitrum"] as const).map((c) => (
                        <button
                          key={c}
                          onClick={() => setSourceChain(c)}
                          className={`px-3 py-1.5 rounded-full border-2 capitalize ${
                            sourceChain === c ? "bg-lilac border-ink text-ink" : "bg-white border-ink/20 text-muted"
                          }`}
                        >
                          {c} USDC
                        </button>
                      ))}
                    </div>
                  </div>

                  {destVenue === "lighter" && !lighterAccount?.found && (
                    <div className="bg-long-tint/70 rounded-xl border-2 border-ink px-3 py-1.5 text-[11px] font-extrabold text-long-ink">
                      First Lighter deposit auto-creates your free L2 account right here ($5 min · $0 bridge fee).
                    </div>
                  )}

                <div className="flex gap-2 items-center">
                  <div className="relative flex-1">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-display font-bold text-muted">
                      $
                    </span>
                    <input
                      type="number"
                      min={destVenue === "lighter" && !lighterAccount?.found ? 5 : 2}
                      step="any"
                      value={amountStr}
                      onChange={(e) => setAmountStr(e.target.value)}
                      className="w-full h-11 pl-7 pr-3 rounded-[14px] border-2 border-ink bg-ground font-mono font-bold text-sm"
                      placeholder="Amount USDC"
                    />
                  </div>
                  {(destVenue === "lighter" && !lighterAccount?.found ? [5, 10, 25, 100] : [4, 10, 25, 100]).map((v) => (
                    <button
                      key={v}
                      onClick={() => setAmountStr(String(v))}
                      className="h-11 px-2.5 rounded-[14px] border-2 border-ink bg-white font-display font-semibold text-xs press"
                    >
                      ${v}
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleDeposit}
                  disabled={busyAction === "deposit" || parsedAmount < 2}
                  className="h-12 rounded-[18px] bg-long sticker press font-display font-bold text-base inline-flex items-center justify-center gap-2"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  {busyAction === "deposit"
                    ? "Bridging USDC…"
                    : `Deposit $${parsedAmount || 0} → ${destVenue === "lighter" ? "Lighter" : "Hyperliquid"}`}
                </button>

                <a
                  href={LIGHTER_REF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-center text-[11.5px] font-extrabold text-muted underline inline-flex items-center justify-center gap-1"
                >
                  Open official Lighter app <ExternalLink className="w-3 h-3" />
                </a>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWithdrawVenue("hyperliquid")}
                    className={`p-2.5 rounded-2xl border-2 text-left press ${
                      withdrawVenue === "hyperliquid" ? "bg-aqua border-ink" : "bg-ground border-ink/20"
                    }`}
                  >
                    <div className="font-display font-bold text-sm">Hyperliquid</div>
                    <div className="text-[11px] font-extrabold text-long-ink">~$0.02 Relay fee (~10s)</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWithdrawVenue("lighter")}
                    className={`p-2.5 rounded-2xl border-2 text-left press ${
                      withdrawVenue === "lighter" ? "bg-long-tint border-ink" : "bg-ground border-ink/20"
                    }`}
                  >
                    <div className="font-display font-bold text-sm">Lighter L2</div>
                    <div className="text-[11px] font-extrabold text-long-ink">~$0.03 Relay fee (~10s)</div>
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <span className="text-muted">Receive on:</span>
                  {(["base", "arbitrum"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setWithdrawChain(c)}
                      className={`px-3 py-1 rounded-full border-2 capitalize ${
                        withdrawChain === c ? "bg-lilac border-ink text-ink" : "bg-white border-ink/20 text-muted"
                      }`}
                    >
                      {c} USDC
                    </button>
                  ))}
                </div>

                <p className="text-[11px] font-bold text-muted m-0 leading-snug">
                  {withdrawVenue === "hyperliquid"
                    ? "Low-fee Relay exit ($1 min): ~$0.02 total fee (98% cheaper than $1 native Arbitrum withdraw). Lands in ~10s."
                    : "Relay instant exit ($1 min): ~$0.03 relayer fee ($0–$1 Lighter L2 transfer fee depending on account tier, $0 L1 gas). Lands in ~10s."}
                </p>

                <div className="flex gap-2 items-center">
                  <div className="relative flex-1">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-display font-bold text-muted">
                      $
                    </span>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={amountStr}
                      onChange={(e) => setAmountStr(e.target.value)}
                      className="w-full h-11 pl-7 pr-3 rounded-[14px] border-2 border-ink bg-ground font-mono font-bold text-sm"
                      placeholder="Withdraw USDC"
                    />
                  </div>
                  {withdrawVenue === "hyperliquid" && hlAccount && hlAccount.withdrawable >= 1 && (
                    <button
                      type="button"
                      onClick={() => setAmountStr(hlAccount.withdrawable.toFixed(2))}
                      className="h-11 px-3 rounded-[14px] border-2 border-ink bg-lemon font-display font-bold text-xs press"
                    >
                      Max
                    </button>
                  )}
                  {withdrawVenue === "lighter" && lighterAccount && lighterAccount.available >= 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setAmountStr(
                          (lighterAccount.available >= 2.05
                            ? lighterAccount.available - 1.02
                            : lighterAccount.available
                          ).toFixed(2)
                        )
                      }
                      className="h-11 px-3 rounded-[14px] border-2 border-ink bg-lemon font-display font-bold text-xs press"
                    >
                      Max
                    </button>
                  )}
                </div>

                <button
                  onClick={handleWithdraw}
                  disabled={busyAction === "withdraw" || parsedAmount < 1}
                  className="h-12 rounded-[18px] bg-aqua sticker press font-display font-bold text-base inline-flex items-center justify-center gap-2"
                >
                  <ArrowUpFromLine className="w-4 h-4" />
                  {busyAction === "withdraw"
                    ? "Withdrawing…"
                    : `Withdraw $${parsedAmount || 0} → ${withdrawChain === "base" ? "Base" : "Arbitrum"} USDC`}
                </button>

                {withdrawVenue === "hyperliquid" && (
                  <button
                    type="button"
                    onClick={() => void onWithdrawHl(parsedAmount)}
                    disabled={busyAction === "withdraw" || parsedAmount < 2}
                    className="text-center text-[11px] font-extrabold text-muted underline"
                  >
                    Or use native Hyperliquid Arbitrum Bridge ($1 fee)
                  </button>
                )}
              </>
            )}

              <p className="text-[10.5px] font-bold text-muted text-center m-0 leading-snug">
                100% non-custodial: Lighter charges 0.00% maker/taker fees; Hyperliquid builder fee is{" "}
                {(BUILDER_FEE_BPS / 100).toFixed(2)}%.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
