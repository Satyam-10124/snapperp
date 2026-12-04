import { useCallback, useEffect, useRef, useState } from "react";
import type { Address, WalletClient } from "viem";
import GlassyDashboard from "@/components/ui/glassy-dashboard";
import {
  depositUsdcToHyperliquid,
  depositUsdcToLighterViaRelay,
  fetchUserChainBalances,
  type UserChainBalances,
} from "@/lib/funds";
import {
  approveSnapPerpBuilder,
  bindSnapPerpReferrer,
  closeRealHlPosition,
  connectEvmWallet,
  enableOneTapTrading,
  executeRealHlScalp,
  fetchRealHlAccount,
  ratchetRealStopToBreakeven,
  withdrawUsdcFromHyperliquid,
  type LiveHlAccountState,
  type LiveHlPosition,
} from "@/lib/hyperliquid";
import {
  closePaperScalp,
  loadPaperPortfolio,
  lockPaperBreakeven,
  openPaperScalp,
  resetPaperPortfolio,
  tickPaperPositions,
  type ClosedScalpRecord,
  type PaperPortfolioState,
  type PaperPosition,
} from "@/lib/paper-engine";
import { fetchLiveWallSnapshots, type ComputedScalpPlan, type MarketWallSnapshot } from "@/lib/wall-scanner";

function readIncomingRef(): string {
  if (typeof window === "undefined") return "";
  const ref = new URLSearchParams(window.location.search).get("ref") || "";
  if (ref) {
    try {
      localStorage.setItem("snapperp_ref", ref);
    } catch {
      // ignore
    }
    return ref;
  }
  try {
    return localStorage.getItem("snapperp_ref") || "";
  } catch {
    return "";
  }
}

export default function App() {
  const [mode, setMode] = useState<"PAPER" | "LIVE">("PAPER");
  const [markets, setMarkets] = useState<MarketWallSnapshot[]>([]);
  const [mids, setMids] = useState<Record<string, number>>({});
  const [updatedAt, setUpdatedAt] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [riskUsd, setRiskUsd] = useState(2);
  const [paper, setPaper] = useState<PaperPortfolioState>(loadPaperPortfolio);
  const [walletAddress, setWalletAddress] = useState<Address | null>(null);
  const walletClientRef = useRef<WalletClient | null>(null);
  const [hlAccount, setHlAccount] = useState<LiveHlAccountState | null>(null);
  const [chainBalances, setChainBalances] = useState<UserChainBalances | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [latestReceipt, setLatestReceipt] = useState<ClosedScalpRecord | null>(null);
  const [banner, setBanner] = useState<{ tone: "teal" | "coral"; text: string } | null>(null);
  const [incomingRef] = useState<string>(readIncomingRef);

  const assetIndexMapRef = useRef<Record<string, number>>({});
  const pxDecMapRef = useRef<Record<string, number>>({});

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const snap = await fetchLiveWallSnapshots();
      setMarkets(snap.markets);
      setMids(snap.mids);
      setUpdatedAt(snap.updatedAt);

      const idxMap: Record<string, number> = {};
      const decMap: Record<string, number> = {};
      for (const m of snap.markets) {
        idxMap[m.symbol] = m.hlAssetIndex;
        decMap[m.symbol] = m.pxDecimals;
      }
      assetIndexMapRef.current = idxMap;
      pxDecMapRef.current = decMap;

      setPaper((prev) => {
        const { next, autoClosed } = tickPaperPositions(prev, snap.mids);
        if (autoClosed.length) {
          const last = autoClosed[autoClosed.length - 1];
          setLatestReceipt(last);
          if (last.pnlUsd < 0) setRiskUsd(1);
          setBanner({
            tone: last.pnlUsd >= 0 ? "teal" : "coral",
            text: `Auto-${last.reason.replace("_", " ")} on ${last.symbol}: ${last.pnlUsd >= 0 ? "+" : ""}$${last.pnlUsd.toFixed(2)} (${last.rMultiple}R)`,
          });
        }
        return next;
      });

      if (walletAddress) {
        const [acct, bals] = await Promise.all([
          fetchRealHlAccount(walletAddress, snap.mids, idxMap).catch(() => null),
          fetchUserChainBalances(walletAddress).catch(() => null),
        ]);
        if (acct) setHlAccount(acct);
        if (bals) setChainBalances(bals);
      }
    } finally {
      setRefreshing(false);
    }
  }, [walletAddress]);

  useEffect(() => {
    refreshAll();
    const timer = setInterval(refreshAll, 6_000);
    return () => clearInterval(timer);
  }, [refreshAll]);

  const handleConnectWallet = async () => {
    setWalletBusy(true);
    try {
      const { address, walletClient } = await connectEvmWallet();
      walletClientRef.current = walletClient;
      setWalletAddress(address);
      const [acct, bals] = await Promise.all([
        fetchRealHlAccount(address, mids, assetIndexMapRef.current),
        fetchUserChainBalances(address),
      ]);
      setHlAccount(acct);
      setChainBalances(bals);
      setMode("LIVE");
      setBanner({
        tone: "teal",
        text: `Connected ${address.slice(0, 6)}...${address.slice(-4)} · HL: $${acct.accountValue.toFixed(2)} · Lighter L2: $${bals.lighterCollateral.toFixed(2)}`,
      });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Wallet connection failed." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleEnableOneTap = async () => {
    if (!walletClientRef.current || !walletAddress) {
      setBanner({ tone: "coral", text: "Connect your wallet first." });
      return;
    }
    setWalletBusy(true);
    try {
      await enableOneTapTrading(walletClientRef.current, walletAddress, !hlAccount?.builderApproved);
      const acct = await fetchRealHlAccount(walletAddress, mids, assetIndexMapRef.current);
      setHlAccount(acct);
      setBanner({
        tone: "teal",
        text: "1-Tap Zero-Popup Trading + 3 bps Builder Code active! Every card now executes in <300ms.",
      });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "1-Tap setup cancelled." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleApproveBuilder = async () => {
    if (!walletClientRef.current || !walletAddress) return;
    setWalletBusy(true);
    try {
      await approveSnapPerpBuilder(walletClientRef.current);
      const acct = await fetchRealHlAccount(walletAddress, mids, assetIndexMapRef.current);
      setHlAccount(acct);
      setBanner({ tone: "teal", text: "Hyperliquid 3 bps Builder Code approved on-chain!" });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Builder approval failed." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleBindReferrer = async (code: string) => {
    if (!walletClientRef.current) return;
    setWalletBusy(true);
    try {
      await bindSnapPerpReferrer(walletClientRef.current, code);
      setBanner({ tone: "teal", text: `Referral code "${code.toUpperCase()}" bound on-chain!` });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Referral bind failed." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleDepositHl = async (amountUsd: number) => {
    if (!walletClientRef.current || !walletAddress) return;
    setWalletBusy(true);
    try {
      if ((chainBalances?.arbUsdc ?? 0) < amountUsd && (chainBalances?.baseUsdc ?? 0) >= amountUsd) {
        const { txHash, feeUsd } = await depositUsdcToLighterViaRelay(walletAddress, "base", amountUsd, "hyperliquid");
        setBanner({
          tone: "teal",
          text: `Bridged $${amountUsd} Base USDC → Hyperliquid Perps L1! (~$${feeUsd} relayer · TX ${txHash.slice(0, 10)}...)`,
        });
      } else {
        const tx = await depositUsdcToHyperliquid(walletClientRef.current, walletAddress, amountUsd);
        setBanner({
          tone: "teal",
          text: `Deposited $${amountUsd} Arbitrum USDC → Hyperliquid Bridge2! Credits in <60s (TX ${tx.slice(0, 10)}...)`,
        });
      }
      refreshAll();
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Deposit cancelled." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleWithdrawHl = async (amountUsd: number) => {
    if (!walletClientRef.current || !walletAddress) return;
    setWalletBusy(true);
    try {
      await withdrawUsdcFromHyperliquid(walletClientRef.current, walletAddress, amountUsd);
      setBanner({ tone: "teal", text: `Withdrawal of $${amountUsd} USDC submitted to your Arbitrum wallet!` });
      refreshAll();
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Withdrawal failed." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleDepositLighter = async (chain: "base" | "arbitrum", amountUsd: number) => {
    if (!walletAddress) return;
    setWalletBusy(true);
    try {
      const { txHash, feeUsd } = await depositUsdcToLighterViaRelay(walletAddress, chain, amountUsd);
      setBanner({
        tone: "teal",
        text: `Bridged $${amountUsd} USDC (${chain}) → your Lighter L2 ($0 protocol fee, ~$${feeUsd} gas · TX ${txHash.slice(0, 10)}...)`,
      });
      refreshAll();
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Lighter bridge cancelled." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleSnapScalp = async (plan: ComputedScalpPlan) => {
    if (mode === "PAPER") {
      setPaper((prev) => openPaperScalp(prev, plan));
      setBanner({
        tone: "teal",
        text: `Demo Snapped ${plan.market.side} ${plan.market.symbol} @ $${plan.entryPx} (Risk -$${plan.riskUsd} → Win +$${plan.rewardUsd})`,
      });
      return;
    }

    if (!walletClientRef.current || !walletAddress) {
      setBanner({ tone: "coral", text: "Connect your wallet first to snap live USDC scalps." });
      return;
    }

    try {
      await executeRealHlScalp(walletClientRef.current, walletAddress, plan, Boolean(hlAccount?.builderApproved));
      const acct = await fetchRealHlAccount(walletAddress, mids, assetIndexMapRef.current);
      setHlAccount(acct);
      setBanner({
        tone: "teal",
        text: `LIVE Filled: ${plan.market.side} ${plan.size} ${plan.market.symbol} @ ~$${plan.entryPx} (Auto SL $${plan.slPx} / TP $${plan.tpPx})`,
      });
    } catch (e: any) {
      setBanner({ tone: "coral", text: `Hyperliquid L1: ${e?.message || "Order rejected"}` });
    }
  };

  const handleClosePaper = (pos: PaperPosition) => {
    const px = mids[pos.symbol] || pos.entryPx;
    const { next, closed } = closePaperScalp(paper, pos.id, px, "MANUAL");
    setPaper(next);
    if (closed) {
      setLatestReceipt(closed);
      if (closed.pnlUsd < 0) setRiskUsd(1);
      setBanner({
        tone: closed.pnlUsd >= 0 ? "teal" : "coral",
        text: `Cashed out ${closed.symbol}: ${closed.pnlUsd >= 0 ? "+" : ""}$${closed.pnlUsd.toFixed(2)} (${closed.rMultiple}R) · Streak ${closed.streakAfter}`,
      });
    }
  };

  const handleCloseLive = async (pos: LiveHlPosition) => {
    if (!walletClientRef.current || !walletAddress) return;
    try {
      await closeRealHlPosition(walletClientRef.current, walletAddress, pos, pxDecMapRef.current[pos.coin] ?? 2);
      const acct = await fetchRealHlAccount(walletAddress, mids, assetIndexMapRef.current);
      setHlAccount(acct);
      setLatestReceipt({
        id: `HL-${Date.now().toString(36).toUpperCase()}`,
        symbol: pos.coin,
        side: pos.side,
        mode: "LIVE",
        size: pos.size,
        entryPx: pos.entryPx,
        exitPx: pos.markPx,
        pnlUsd: Number(pos.uPnL.toFixed(2)),
        rMultiple: Number((pos.uPnL / Math.max(1, riskUsd)).toFixed(2)),
        vibeTag: "Hyperliquid L1",
        reason: "MANUAL",
        closedAt: Date.now(),
        streakAfter: pos.uPnL >= 0 ? paper.streak + 1 : 0,
      });
      setBanner({ tone: "teal", text: `Cashed out LIVE ${pos.coin} on Hyperliquid L1!` });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Close failed." });
    }
  };

  const handleLockLiveBe = async (pos: LiveHlPosition) => {
    if (!walletClientRef.current || !walletAddress) return;
    try {
      await ratchetRealStopToBreakeven(walletClientRef.current, walletAddress, pos, pxDecMapRef.current[pos.coin] ?? 2);
      setBanner({ tone: "teal", text: `Locked LIVE ${pos.coin} SL at Breakeven+ on Hyperliquid L1!` });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Failed to update L1 stop." });
    }
  };

  return (
    <GlassyDashboard
      workspaceName="SNAPPERP"
      panelFrost={14}
      initialTheme="light"
      mode={mode}
      onModeChange={setMode}
      markets={markets}
      mids={mids}
      updatedAt={updatedAt}
      refreshing={refreshing}
      onRefresh={refreshAll}
      riskUsd={riskUsd}
      onRiskChange={setRiskUsd}
      paper={paper}
      onResetPaper={() => {
        setPaper(resetPaperPortfolio());
        setBanner({ tone: "teal", text: "Demo bankroll reset to $1,000.00." });
      }}
      hlAccount={hlAccount}
      chainBalances={chainBalances}
      walletBusy={walletBusy}
      onConnectWallet={handleConnectWallet}
      onEnableOneTap={handleEnableOneTap}
      onApproveBuilder={handleApproveBuilder}
      onBindReferrer={handleBindReferrer}
      onDepositHl={handleDepositHl}
      onWithdrawHl={handleWithdrawHl}
      onDepositLighter={handleDepositLighter}
      onSnapScalp={handleSnapScalp}
      onClosePaper={handleClosePaper}
      onLockPaperBe={(id) => {
        setPaper((prev) => lockPaperBreakeven(prev, id));
        setBanner({ tone: "teal", text: "Profit locked at Breakeven+!" });
      }}
      onCloseLive={handleCloseLive}
      onLockLiveBe={handleLockLiveBe}
      latestReceipt={latestReceipt}
      onDismissReceipt={() => setLatestReceipt(null)}
      statusBanner={banner}
      onClearBanner={() => setBanner(null)}
      incomingRef={incomingRef}
    />
  );
}
