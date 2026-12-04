import { useCallback, useEffect, useRef, useState } from "react";
import type { Address, WalletClient } from "viem";
import GlassyDashboard from "@/components/ui/glassy-dashboard";
import {
  approveSnapPerpBuilder,
  bindSnapPerpReferrer,
  closeRealHlPosition,
  connectEvmWallet,
  executeRealHlScalp,
  fetchRealHlAccount,
  ratchetRealStopToBreakeven,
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
  const [walletBusy, setWalletBusy] = useState(false);
  const [latestReceipt, setLatestReceipt] = useState<ClosedScalpRecord | null>(null);
  const [banner, setBanner] = useState<{ tone: "teal" | "coral"; text: string } | null>(null);
  const [incomingRef] = useState<string>(readIncomingRef);

  const assetIndexMapRef = useRef<Record<string, number>>({});
  const pxDecMapRef = useRef<Record<string, number>>({});

  const refreshMarketWalls = useCallback(async () => {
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

      // Auto-tick paper positions for SL, TP & Auto-BE+ Ratchet
      setPaper((prev) => {
        const { next, autoClosed } = tickPaperPositions(prev, snap.mids);
        if (autoClosed.length) {
          const last = autoClosed[autoClosed.length - 1];
          setLatestReceipt(last);
          if (last.pnlUsd < 0) setRiskUsd(1); // Anti-Tilt Shield!
          setBanner({
            tone: last.pnlUsd >= 0 ? "teal" : "coral",
            text: `Auto-${last.reason.replace("_", " ")} on ${last.symbol}: ${last.pnlUsd >= 0 ? "+" : ""}$${last.pnlUsd.toFixed(2)} (${last.rMultiple}R)`,
          });
        }
        return next;
      });

      if (walletAddress) {
        const acct = await fetchRealHlAccount(walletAddress, snap.mids, idxMap).catch(() => null);
        if (acct) setHlAccount(acct);
      }
    } finally {
      setRefreshing(false);
    }
  }, [walletAddress]);

  useEffect(() => {
    refreshMarketWalls();
    const timer = setInterval(refreshMarketWalls, 6_000);
    return () => clearInterval(timer);
  }, [refreshMarketWalls]);

  const handleConnectWallet = async () => {
    setWalletBusy(true);
    try {
      const { address, walletClient } = await connectEvmWallet();
      walletClientRef.current = walletClient;
      setWalletAddress(address);
      const acct = await fetchRealHlAccount(address, mids, assetIndexMapRef.current);
      setHlAccount(acct);
      setMode("LIVE");
      setBanner({
        tone: "teal",
        text: `Connected ${address.slice(0, 6)}...${address.slice(-4)} · Hyperliquid Equity: $${acct.accountValue.toFixed(2)}`,
      });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Wallet connection failed." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleApproveBuilder = async () => {
    if (!walletClientRef.current || !walletAddress) {
      setBanner({ tone: "coral", text: "Connect your wallet first to approve the Hyperliquid Builder Code." });
      return;
    }
    setWalletBusy(true);
    try {
      await approveSnapPerpBuilder(walletClientRef.current);
      const acct = await fetchRealHlAccount(walletAddress, mids, assetIndexMapRef.current);
      setHlAccount(acct);
      setBanner({ tone: "teal", text: "Hyperliquid Builder Code approved on-chain! All live scalps now support 1-tap routing." });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Builder approval rejected." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleBindReferrer = async (code: string) => {
    if (!walletClientRef.current) {
      setBanner({ tone: "coral", text: "Connect your wallet first to bind a Hyperliquid referral code." });
      return;
    }
    setWalletBusy(true);
    try {
      await bindSnapPerpReferrer(walletClientRef.current, code);
      setBanner({ tone: "teal", text: `Hyperliquid referral code "${code.toUpperCase()}" bound on-chain!` });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Referral binding failed (accounts with existing referrer cannot rebind)." });
    } finally {
      setWalletBusy(false);
    }
  };

  const handleSnapScalp = async (plan: ComputedScalpPlan) => {
    if (mode === "PAPER") {
      setPaper((prev) => openPaperScalp(prev, plan));
      setBanner({
        tone: "teal",
        text: `Paper Snapped ${plan.market.side} ${plan.size} ${plan.market.symbol} @ $${plan.entryPx} (SL $${plan.slPx} / TP $${plan.tpPx} · ${plan.rr}R)`,
      });
      return;
    }

    if (!walletClientRef.current || !walletAddress) {
      setBanner({ tone: "coral", text: "Connect your EVM wallet first to execute real Hyperliquid scalps." });
      return;
    }

    try {
      await executeRealHlScalp(walletClientRef.current, plan, Boolean(hlAccount?.builderApproved));
      const acct = await fetchRealHlAccount(walletAddress, mids, assetIndexMapRef.current);
      setHlAccount(acct);
      setBanner({
        tone: "teal",
        text: `LIVE L1 Bracket Filled: ${plan.market.side} ${plan.size} ${plan.market.symbol} @ ~$${plan.entryPx} (SL $${plan.slPx} / TP $${plan.tpPx})`,
      });
    } catch (e: any) {
      setBanner({ tone: "coral", text: `Hyperliquid L1 Error: ${e?.message || "Order rejected"}` });
    }
  };

  const handleClosePaper = (pos: PaperPosition) => {
    const px = mids[pos.symbol] || pos.entryPx;
    const { next, closed } = closePaperScalp(paper, pos.id, px, "MANUAL");
    setPaper(next);
    if (closed) {
      setLatestReceipt(closed);
      if (closed.pnlUsd < 0) setRiskUsd(1); // Anti-Tilt Shield auto-scales risk down!
      setBanner({
        tone: closed.pnlUsd >= 0 ? "teal" : "coral",
        text: `Closed ${closed.symbol}: ${closed.pnlUsd >= 0 ? "+" : ""}$${closed.pnlUsd.toFixed(2)} (${closed.rMultiple}R) · Streak ${closed.streakAfter}`,
      });
    }
  };

  const handleCloseLive = async (pos: LiveHlPosition) => {
    if (!walletClientRef.current || !walletAddress) return;
    try {
      await closeRealHlPosition(walletClientRef.current, pos, pxDecMapRef.current[pos.coin] ?? 2);
      const acct = await fetchRealHlAccount(walletAddress, mids, assetIndexMapRef.current);
      setHlAccount(acct);
      const rec: ClosedScalpRecord = {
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
      };
      setLatestReceipt(rec);
      setBanner({ tone: "teal", text: `Closed LIVE ${pos.coin} position on Hyperliquid L1.` });
    } catch (e: any) {
      setBanner({ tone: "coral", text: e?.message || "Failed to close position." });
    }
  };

  const handleLockLiveBe = async (pos: LiveHlPosition) => {
    if (!walletClientRef.current || !walletAddress) return;
    try {
      await ratchetRealStopToBreakeven(walletClientRef.current, walletAddress, pos, pxDecMapRef.current[pos.coin] ?? 2);
      setBanner({ tone: "teal", text: `Ratcheted LIVE ${pos.coin} SL to Breakeven+ on Hyperliquid L1!` });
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
      onRefresh={refreshMarketWalls}
      riskUsd={riskUsd}
      onRiskChange={setRiskUsd}
      paper={paper}
      onResetPaper={() => {
        setPaper(resetPaperPortfolio());
        setBanner({ tone: "teal", text: "Paper bankroll reset to $1,000.00." });
      }}
      hlAccount={hlAccount}
      walletBusy={walletBusy}
      onConnectWallet={handleConnectWallet}
      onApproveBuilder={handleApproveBuilder}
      onBindReferrer={handleBindReferrer}
      onSnapScalp={handleSnapScalp}
      onClosePaper={handleClosePaper}
      onLockPaperBe={(id) => {
        setPaper((prev) => lockPaperBreakeven(prev, id));
        setBanner({ tone: "teal", text: "Paper stop ratcheted to Breakeven+!" });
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
