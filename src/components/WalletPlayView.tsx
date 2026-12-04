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
} from "lucide-react";
import { getLevelInfo } from "../lib/paper-engine";
import type { DbSnapRecord, DbUserProfile } from "../lib/api";
import {
  BUILDER_FEE_BPS,
  DEFAULT_REFERRAL_CODE,
  LIGHTER_REF_URL,
  type LiveHlAccountState,
} from "../lib/hyperliquid";
import type { UserChainBalances } from "../lib/funds";
import Teddy from "./Teddy";
import { shortAddr } from "./Bits";

const UNLOCK_WINS = 3;

export default function WalletPlayView({
  mode,
  setMode,
  user,
  closedSnaps,
  walletAddress,
  walletName,
  hlAccount,
  chainBalances,
  busyAction,
  onSaveHandle,
  onOpenConnectModal,
  onDisconnectWallet,
  onEnableOneTap,
  onTransferSpotToPerp,
  onBindReferral,
  onDepositRelay,
  onDepositHlArb,
  onWithdrawHl,
  onRefreshBalances,
  onResetPaper,
  onGoCards,
}: {
  mode: "PAPER" | "LIVE";
  setMode: (m: "PAPER" | "LIVE") => void;
  user: DbUserProfile | null;
  closedSnaps: DbSnapRecord[];
  walletAddress: string | null;
  walletName: string | null;
  hlAccount: LiveHlAccountState | null;
  chainBalances: UserChainBalances | null;
  busyAction: string | null;
  onSaveHandle: (newHandle: string) => Promise<void>;
  onOpenConnectModal: () => void;
  onDisconnectWallet: () => Promise<void>;
  onEnableOneTap: () => Promise<void>;
  onTransferSpotToPerp: (amountUsd: number) => Promise<void>;
  onBindReferral: () => Promise<void>;
  onDepositRelay: (chain: "base" | "arbitrum", amountUsd: number, dest: "lighter" | "hyperliquid") => Promise<void>;
  onDepositHlArb: (amountUsd: number) => Promise<void>;
  onWithdrawHl: (amountUsd: number) => Promise<void>;
  onRefreshBalances: () => Promise<void>;
  onResetPaper: () => void;
  onGoCards: () => void;
}) {
  const [fundTab, setFundTab] = useState<"deposit" | "withdraw">("deposit");
  const [destVenue, setDestVenue] = useState<"lighter" | "hyperliquid">("lighter");
  const [sourceChain, setSourceChain] = useState<"base" | "arbitrum">("base");
  const [amountStr, setAmountStr] = useState("4");
  const [editingHandle, setEditingHandle] = useState(false);
  const [handleDraft, setHandleDraft] = useState(user?.handle || "");

  useEffect(() => {
    if (user?.handle && !editingHandle) setHandleDraft(user.handle);
  }, [user?.handle, editingHandle]);

  const xp = user?.xp ?? 120;
  const paperCash = user?.paperCash ?? 1000;
  const bestStreak = user?.bestStreak ?? 0;
  const level = getLevelInfo(xp);
  const wins = closedSnaps.filter((t) => t.pnlUsd > 0);
  const recent3 = closedSnaps.slice(0, UNLOCK_WINS);
  const parsedAmount = Number(amountStr) || 0;

  async function submitHandle() {
    if (!handleDraft.trim()) return;
    try {
      await onSaveHandle(handleDraft.trim());
      setEditingHandle(false);
    } catch {
      // toast handled by parent
    }
  }

  async function handleDeposit() {
    if (!walletAddress) {
      toast("Connect your wallet first!");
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
    return onWithdrawHl(parsedAmount);
  }

  return (
    <div className="px-4 sm:px-5 lg:px-0 pb-28 lg:pb-8 flex flex-col items-center gap-3.5">
      {/* DB-Synced User Profile + Level + Mode Switcher */}
      <div className="w-full bg-white rounded-[26px] sticker p-4 flex flex-col items-center gap-3 mt-1">
        <div className="flex items-center gap-3 w-full">
          <div className="w-16 h-16 rounded-full bg-lilac border-2 border-ink flex items-center justify-center shrink-0">
            <Teddy size={54} mood={walletAddress && hlAccount?.oneTapEnabled ? "rich" : "happy"} />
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
              Lv.{level.level} {level.tier} · {xp.toLocaleString()} XP · Best {bestStreak}🔥
            </div>
            <div className="h-2.5 mt-1.5 rounded-full bg-ground border border-ink overflow-hidden">
              <div
                className="h-full bg-lemon transition-all duration-300"
                style={{ width: `${level.progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Synced DB Stats Mini Strip */}
        <div className="w-full grid grid-cols-3 gap-1.5 text-center">
          <div className="bg-ground rounded-xl py-1.5 px-2 border border-ink/15">
            <div className="text-[10px] font-extrabold text-muted">Volume</div>
            <div className="font-display font-bold text-xs">
              ${Math.round(user?.totalVolumeUsd ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-ground rounded-xl py-1.5 px-2 border border-ink/15">
            <div className="text-[10px] font-extrabold text-muted">Net PnL</div>
            <div
              className={`font-display font-bold text-xs ${
                (user?.totalPnlUsd ?? 0) >= 0 ? "text-long-ink" : "text-short-ink"
              }`}
            >
              {(user?.totalPnlUsd ?? 0) >= 0 ? "+" : "-"}$
              {Math.abs(user?.totalPnlUsd ?? 0).toFixed(2)}
            </div>
          </div>
          <div className="bg-ground rounded-xl py-1.5 px-2 border border-ink/15">
            <div className="text-[10px] font-extrabold text-muted inline-flex items-center gap-0.5">
              <Users className="w-2.5 h-2.5" /> Invites
            </div>
            <div className="font-display font-bold text-xs">{user?.referralCount ?? 0}</div>
          </div>
        </div>

        {/* Instant Practice vs Real USDC Toggle */}
        <div className="w-full grid grid-cols-2 gap-2 bg-ground p-1.5 rounded-[18px] border-2 border-ink">
          <button
            onClick={() => setMode("PAPER")}
            className={`h-10 rounded-[13px] font-display font-bold text-sm transition-all ${
              mode === "PAPER"
                ? "bg-lemon text-ink border-2 border-ink shadow-[2px_2px_0_#16122b]"
                : "text-muted"
            }`}
          >
            🎮 Practice (${paperCash.toFixed(0)})
          </button>
          <button
            onClick={() => setMode("LIVE")}
            className={`h-10 rounded-[13px] font-display font-bold text-sm transition-all ${
              mode === "LIVE"
                ? "bg-aqua text-ink border-2 border-ink shadow-[2px_2px_0_#16122b]"
                : "text-muted"
            }`}
          >
            ⚡ Real USDC
          </button>
        </div>
      </div>

      {/* Duolingo 3-Win Practice Challenge Card */}
      <div className="w-full bg-white rounded-[24px] sticker px-4 py-3.5">
        <div className="flex justify-between items-center mb-2">
          <div className="font-display font-bold text-[16px]">Daily 3-Win Challenge</div>
          <div className="text-xs font-extrabold text-muted">
            {Math.min(wins.length, UNLOCK_WINS)} / {UNLOCK_WINS} wins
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
                  {t.symbol} {win ? "+" : "-"}${Math.abs(t.pnlUsd).toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-xs font-bold text-muted mt-2.5">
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

      {/* Real Non-Custodial Wallet & 1-Tap Execution Card */}
      <div className="w-full bg-white rounded-[24px] sticker p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="font-display font-bold text-[17px] flex items-center gap-1.5">
            <Wallet className="w-4 h-4" /> Your Wallet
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
                title="Disconnect wallet"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="text-[11px] font-extrabold text-muted">Desktop + Mobile WC</span>
          )}
        </div>

        {!walletAddress ? (
          <button
            onClick={onOpenConnectModal}
            disabled={busyAction === "connect"}
            className="h-13 py-3 rounded-[18px] bg-aqua sticker press font-display font-bold text-base inline-flex items-center justify-center gap-2"
          >
            <Wallet className="w-4 h-4" />
            {busyAction === "connect" ? "Connecting…" : "Connect Wallet / WalletConnect"}
          </button>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-ground rounded-2xl p-2.5 border-2 border-ink/15">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-extrabold text-muted">
                    Hyperliquid {hlAccount?.isUnified ? "Unified" : "Perps"}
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
                  {!hlAccount?.isUnified && (hlAccount?.spotUsdcAvailable ?? 0) > 0
                    ? ` · Spot $${hlAccount!.spotUsdcAvailable.toFixed(2)}`
                    : ""}
                </div>
              </div>

              <div className="bg-long-tint/60 rounded-2xl p-2.5 border-2 border-ink/15">
                <div className="text-[10.5px] font-extrabold text-long-ink">Lighter L2 ($0 fee)</div>
                <div className="font-display font-bold text-lg">
                  ${(chainBalances?.lighterCollateral ?? 0).toFixed(2)}
                </div>
                <div className="text-[10.5px] font-bold text-long-ink">
                  {chainBalances?.lighterFound
                    ? `Free $${chainBalances.lighterAvailable.toFixed(2)}`
                    : "Not funded yet"}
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

            {/* If classic (non-unified) Hyperliquid account has Spot USDC, offer 1-tap Spot->Perps transfer */}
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

            <div className="flex flex-col gap-2">
              {hlAccount?.oneTapEnabled && hlAccount?.builderApproved ? (
                <div className="bg-long-tint rounded-2xl border-2 border-ink px-3 py-2.5 flex items-center justify-between text-xs font-extrabold text-long-ink">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> 1-Tap Trading Armed (Saved!)
                  </span>
                  <button
                    onClick={() => {
                      setMode("LIVE");
                      onGoCards();
                    }}
                    className="underline text-ink"
                  >
                    Scalp now →
                  </button>
                </div>
              ) : (
                <button
                  onClick={onEnableOneTap}
                  disabled={busyAction === "onetap"}
                  className="h-12 rounded-[16px] bg-lemon sticker press font-display font-bold text-[15px] inline-flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-4 h-4" />
                  {busyAction === "onetap"
                    ? "Confirm in wallet…"
                    : hlAccount?.onChainAgentActive
                      ? "Sync 1-Tap Key on This Device"
                      : "Enable 1-Tap Scalping (Trading-only)"}
                </button>
              )}

              <button
                onClick={onBindReferral}
                disabled={busyAction === "ref"}
                className="h-10 rounded-[14px] bg-ground border-2 border-ink text-xs font-extrabold press"
              >
                {busyAction === "ref"
                  ? "Binding…"
                  : `Bind Referral Code (${DEFAULT_REFERRAL_CODE}) for 4% Fee Discount`}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Real Non-Custodial Deposit & Withdraw Drawer */}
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
                <div className="text-[11px] font-extrabold text-long-ink">$0 deposit fee · ~$0.02</div>
              </button>
              <button
                onClick={() => setDestVenue("hyperliquid")}
                className={`p-2.5 rounded-2xl border-2 text-left press ${
                  destVenue === "hyperliquid" ? "bg-aqua border-ink" : "bg-ground border-ink/20"
                }`}
              >
                <div className="font-display font-bold text-sm">Hyperliquid</div>
                <div className="text-[11px] font-extrabold text-ink">1-Tap SnapPerp L1</div>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs font-extrabold">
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

            <div className="flex gap-2 items-center">
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-display font-bold text-muted">
                  $
                </span>
                <input
                  type="number"
                  min={2}
                  step="any"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="w-full h-11 pl-7 pr-3 rounded-[14px] border-2 border-ink bg-ground font-mono font-bold text-sm"
                  placeholder="Amount USDC"
                />
              </div>
              {[4, 10, 25, 100].map((v) => (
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
            <p className="text-xs font-bold text-muted m-0">
              Withdraw USDC directly from your Hyperliquid L1 account to your own Arbitrum wallet ($2 min).
            </p>
            <div className="flex gap-2 items-center">
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-display font-bold text-muted">
                  $
                </span>
                <input
                  type="number"
                  min={2}
                  step="any"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="w-full h-11 pl-7 pr-3 rounded-[14px] border-2 border-ink bg-ground font-mono font-bold text-sm"
                  placeholder="Withdraw USDC"
                />
              </div>
              {hlAccount && hlAccount.withdrawable >= 2 && (
                <button
                  onClick={() => setAmountStr(hlAccount.withdrawable.toFixed(2))}
                  className="h-11 px-3 rounded-[14px] border-2 border-ink bg-lemon font-display font-bold text-xs press"
                >
                  Max
                </button>
              )}
            </div>
            <button
              onClick={handleWithdraw}
              disabled={busyAction === "withdraw" || parsedAmount < 2}
              className="h-12 rounded-[18px] bg-aqua sticker press font-display font-bold text-base inline-flex items-center justify-center gap-2"
            >
              <ArrowUpFromLine className="w-4 h-4" />
              {busyAction === "withdraw" ? "Withdrawing…" : `Withdraw $${parsedAmount || 0} to Arbitrum`}
            </button>
          </>
        )}

        <p className="text-[10.5px] font-bold text-muted text-center m-0 leading-snug">
          100% non-custodial: your browser agent can trade only and never withdraw. SnapPerp charges a{" "}
          {(BUILDER_FEE_BPS / 100).toFixed(2)}% builder fee on real trades.
        </p>
      </div>
    </div>
  );
}
