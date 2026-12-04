import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Toaster, toast } from "sonner";
import { Volume2, VolumeX } from "lucide-react";
import type { Address, WalletClient } from "viem";
import {
  fetchLiveWallSnapshots,
  type ComputedScalpPlan,
  type MarketWallSnapshot,
} from "./lib/wall-scanner";
import {
  closePaperScalp,
  loadPaperPortfolio,
  lockPaperBreakeven,
  openPaperScalp,
  resetPaperPortfolio,
  tickPaperPositions,
  type PaperPortfolioState,
} from "./lib/paper-engine";
import {
  bindSnapPerpReferrer,
  closeRealHlPosition,
  connectEvmWallet,
  DEFAULT_REFERRAL_CODE,
  enableOneTapTrading,
  executeRealHlScalp,
  fetchRealHlAccount,
  ratchetRealStopToBreakeven,
  withdrawUsdcFromHyperliquid,
  type LiveHlAccountState,
  type LiveHlPosition,
} from "./lib/hyperliquid";
import {
  depositUsdcToHyperliquid,
  depositUsdcToLighterViaRelay,
  fetchUserChainBalances,
  type UserChainBalances,
} from "./lib/funds";
import { playSfx } from "./lib/sfx";
import Teddy, { type TeddyMood } from "./components/Teddy";
import BottomNav, { type AppTab } from "./components/BottomNav";
import { Drop, StreakPill, shortAddr } from "./components/Bits";
import SwipeCardDeck from "./components/SwipeCardDeck";
import LiveGuardView from "./components/LiveGuardView";
import WinsStudioView from "./components/WinsStudioView";
import WalletPlayView from "./components/WalletPlayView";

const CONFETTI_COLORS = ["#3DDC97", "#FFE45C", "#97FCE4", "#FF7A7A", "#E4DBFF"];

export function App() {
  const [tab, setTab] = useState<AppTab>("cards");
  const [mode, setMode] = useState<"PAPER" | "LIVE">("PAPER");
  const [riskUsd, setRiskUsd] = useState<number>(5);
  const [sfxOn, setSfxOn] = useState<boolean>(true);

  // Market wall feed
  const [markets, setMarkets] = useState<MarketWallSnapshot[]>([]);
  const [mids, setMids] = useState<Record<string, number>>({});
  const [loadingWalls, setLoadingWalls] = useState<boolean>(true);

  // Paper portfolio (persisted in localStorage)
  const [paper, setPaper] = useState<PaperPortfolioState>(() => loadPaperPortfolio());

  // Real non-custodial EVM wallet + Hyperliquid + Lighter + Base/Arb USDC
  const [walletAddress, setWalletAddress] = useState<Address | null>(null);
  const [walletClient, setWalletClient] = useState<WalletClient | null>(null);
  const [hlAccount, setHlAccount] = useState<LiveHlAccountState | null>(null);
  const [chainBalances, setChainBalances] = useState<UserChainBalances | null>(null);

  const [busySnap, setBusySnap] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const midsRef = useRef<Record<string, number>>({});
  const marketsRef = useRef<MarketWallSnapshot[]>([]);

  // Capture incoming ?ref=CODE cleanly for referral attribution
  useEffect(() => {
    window.Telegram?.WebApp?.ready?.();
    window.Telegram?.WebApp?.expand?.();
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      if (ref && /^[A-Za-z0-9_-]{2,20}$/.test(ref)) {
        localStorage.setItem("snapperp_ref_by", ref.toUpperCase());
      }
    } catch {
      // ignore
    }
  }, []);

  const assetIndexMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of markets) map[m.symbol] = m.hlAssetIndex;
    return map;
  }, [markets]);

  const pxDecimalsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of markets) map[m.symbol] = m.pxDecimals;
    return map;
  }, [markets]);

  const refreshAccountAndChains = useCallback(
    async (addr: Address) => {
      const idxMap: Record<string, number> = {};
      for (const m of marketsRef.current) idxMap[m.symbol] = m.hlAssetIndex;
      const [hl, chains] = await Promise.all([
        fetchRealHlAccount(addr, midsRef.current, idxMap).catch(() => null),
        fetchUserChainBalances(addr).catch(() => null),
      ]);
      if (hl) setHlAccount(hl);
      if (chains) setChainBalances(chains);
    },
    []
  );

  // Live 3-DEX wall scanner (polls every 6s)
  const refreshWalls = useCallback(async () => {
    try {
      const snap = await fetchLiveWallSnapshots();
      setMarkets(snap.markets);
      setMids(snap.mids);
      marketsRef.current = snap.markets;
      midsRef.current = snap.mids;

      // Auto-tick paper positions (auto-BE+ ratchet, TP hit, SL hit)
      setPaper((prev) => {
        if (!prev.openPositions.length) return prev;
        const { next, autoClosed } = tickPaperPositions(prev, snap.mids);
        if (autoClosed.length) {
          for (const c of autoClosed) {
            if (c.pnlUsd > 0) {
              playSfx("win", sfxOn);
              confetti({ particleCount: 90, spread: 80, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
              toast.success(`${c.symbol} hit target! +$${c.pnlUsd.toFixed(2)} 🧸✨`);
              setTab("wins");
            } else {
              playSfx("loss", sfxOn);
              toast(`${c.symbol} closed (${c.pnlUsd >= 0 ? "+" : "-"}$${Math.abs(c.pnlUsd).toFixed(2)}). Next wall!`);
            }
          }
        }
        return next;
      });
    } catch {
      // keep previous snapshot
    } finally {
      setLoadingWalls(false);
    }
  }, [sfxOn]);

  useEffect(() => {
    refreshWalls();
    const id = window.setInterval(refreshWalls, 6000);
    return () => window.clearInterval(id);
  }, [refreshWalls]);

  // Poll real balances while wallet connected
  useEffect(() => {
    if (!walletAddress) return;
    refreshAccountAndChains(walletAddress);
    const id = window.setInterval(() => refreshAccountAndChains(walletAddress), 12000);
    return () => window.clearInterval(id);
  }, [walletAddress, refreshAccountAndChains]);

  // Wallet connect
  async function handleConnectWallet() {
    setBusyAction("connect");
    try {
      const { address, walletClient: wc } = await connectEvmWallet();
      setWalletAddress(address);
      setWalletClient(wc);
      playSfx("pop", sfxOn);
      toast.success(`Connected ${shortAddr(address)}`);
      await refreshAccountAndChains(address);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Wallet connection cancelled");
    } finally {
      setBusyAction(null);
    }
  }

  // Enable 1-Tap session agent + 3 bps builder fee
  async function handleEnableOneTap() {
    if (!walletClient || !walletAddress) return handleConnectWallet();
    setBusyAction("onetap");
    try {
      const needsBuilder = !hlAccount?.builderApproved;
      await enableOneTapTrading(walletClient, walletAddress, needsBuilder);
      playSfx("win", sfxOn);
      confetti({ particleCount: 65, spread: 70, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
      toast.success("1-Tap trading armed! Ted can now snap with zero popups.");
      await refreshAccountAndChains(walletAddress);
      setMode("LIVE");
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "1-Tap approval cancelled");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleBindReferral() {
    if (!walletClient) return handleConnectWallet();
    setBusyAction("ref");
    try {
      const code = localStorage.getItem("snapperp_ref_by") || DEFAULT_REFERRAL_CODE;
      await bindSnapPerpReferrer(walletClient, code);
      playSfx("pop", sfxOn);
      toast.success(`Referral ${code} bound! 4% Hyperliquid fee discount active.`);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Could not bind referral code");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDepositRelay(
    originChain: "base" | "arbitrum",
    amountUsd: number,
    destination: "lighter" | "hyperliquid"
  ) {
    if (!walletAddress) return handleConnectWallet();
    setBusyAction("deposit");
    try {
      const { txHash, feeUsd } = await depositUsdcToLighterViaRelay(
        walletAddress,
        originChain,
        amountUsd,
        destination
      );
      playSfx("win", sfxOn);
      toast.success(
        `Deposited $${amountUsd} → ${destination === "lighter" ? "Lighter" : "Hyperliquid"} (~$${feeUsd} fee) · tx ${txHash.slice(0, 8)}…`
      );
      setTimeout(() => refreshAccountAndChains(walletAddress), 4000);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Relay deposit failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDepositHlArb(amountUsd: number) {
    if (!walletClient || !walletAddress) return handleConnectWallet();
    setBusyAction("deposit");
    try {
      const hash = await depositUsdcToHyperliquid(walletClient, walletAddress, amountUsd);
      playSfx("win", sfxOn);
      toast.success(`Sent $${amountUsd} to Hyperliquid Bridge2 · tx ${hash.slice(0, 8)}…`);
      setTimeout(() => refreshAccountAndChains(walletAddress), 5000);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Hyperliquid deposit failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWithdrawHl(amountUsd: number) {
    if (!walletClient || !walletAddress) return handleConnectWallet();
    setBusyAction("withdraw");
    try {
      await withdrawUsdcFromHyperliquid(walletClient, walletAddress, amountUsd);
      playSfx("pop", sfxOn);
      toast.success(`Withdrawal of $${amountUsd.toFixed(2)} USDC requested to Arbitrum!`);
      setTimeout(() => refreshAccountAndChains(walletAddress), 3500);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Withdrawal failed");
    } finally {
      setBusyAction(null);
    }
  }

  // Execute scalp (Practice or Real Hyperliquid L1)
  async function handleSnap(plan: ComputedScalpPlan) {
    if (busySnap) return;
    setBusySnap(true);
    try {
      if (mode === "PAPER") {
        if (paper.openPositions.length >= 3) {
          toast("Ted can guard up to 3 practice scalps at once — close one first!");
          setTab("live");
          return;
        }
        setPaper((prev) => openPaperScalp(prev, plan));
        playSfx("snap", sfxOn);
        confetti({ particleCount: 70, spread: 72, origin: { y: 0.76 }, colors: CONFETTI_COLORS });
        toast.success(`Snapped ${plan.market.side} ${plan.market.symbol} (Practice)!`);
        setTab("live");
      } else {
        if (!walletClient || !walletAddress) {
          toast("Connect your wallet in Wallet tab to trade real USDC!");
          setTab("wallet");
          return;
        }
        if ((hlAccount?.accountValue ?? 0) < 2) {
          toast("Fund your Hyperliquid USDC balance first (or switch to Practice)!");
          setTab("wallet");
          return;
        }
        if (!hlAccount?.oneTapEnabled) {
          toast("Enable 1-Tap Scalping first so Ted can fire instant brackets!");
          setTab("wallet");
          return;
        }
        await executeRealHlScalp(walletClient, walletAddress, plan, Boolean(hlAccount?.builderApproved));
        playSfx("snap", sfxOn);
        confetti({ particleCount: 85, spread: 80, origin: { y: 0.75 }, colors: CONFETTI_COLORS });
        toast.success(`LIVE ${plan.market.side} ${plan.market.symbol} bracket fired on Hyperliquid L1!`);
        await refreshAccountAndChains(walletAddress);
        setTab("live");
      }
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Order failed");
    } finally {
      setBusySnap(false);
    }
  }

  function handleLockPaperBe(id: string) {
    setPaper((prev) => lockPaperBreakeven(prev, id));
    playSfx("ratchet", sfxOn);
    toast.success("Stop ratcheted to Breakeven+ 🔒");
  }

  function handleClosePaper(id: string, exitPx: number) {
    setPaper((prev) => {
      const { next, closed } = closePaperScalp(prev, id, exitPx, "MANUAL");
      if (closed) {
        if (closed.pnlUsd > 0) {
          playSfx("win", sfxOn);
          confetti({ particleCount: 95, spread: 82, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
          toast.success(`Banked +$${closed.pnlUsd.toFixed(2)}! Receipt minted 🧸`);
          setTab("wins");
        } else {
          playSfx("loss", sfxOn);
          toast(`Closed ${closed.pnlUsd >= 0 ? "+" : "-"}$${Math.abs(closed.pnlUsd).toFixed(2)}. Ted says: next wall.`);
        }
      }
      return next;
    });
  }

  async function handleLockRealBe(pos: LiveHlPosition) {
    if (!walletClient || !walletAddress) return;
    setBusyAction(`be-${pos.coin}`);
    try {
      await ratchetRealStopToBreakeven(walletClient, walletAddress, pos, pxDecimalsMap[pos.coin] ?? 2);
      playSfx("ratchet", sfxOn);
      toast.success(`${pos.coin} L1 stop ratcheted to Breakeven+ 🔒`);
      await refreshAccountAndChains(walletAddress);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Failed to update L1 stop");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCloseReal(pos: LiveHlPosition) {
    if (!walletClient || !walletAddress) return;
    setBusyAction(`close-${pos.coin}`);
    try {
      await closeRealHlPosition(walletClient, walletAddress, pos, pxDecimalsMap[pos.coin] ?? 2);
      playSfx(pos.uPnL >= 0 ? "win" : "loss", sfxOn);
      if (pos.uPnL > 0) {
        confetti({ particleCount: 95, spread: 80, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
      }
      toast.success(`Closed ${pos.coin} on Hyperliquid L1!`);
      await refreshAccountAndChains(walletAddress);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Close failed");
    } finally {
      setBusyAction(null);
    }
  }

  const liveCount = mode === "PAPER" ? paper.openPositions.length : hlAccount?.positions.length || 0;
  const winsCount = paper.closedTrades.filter((t) => t.pnlUsd > 0).length;

  const headerMood: TeddyMood =
    liveCount > 0
      ? "guard"
      : paper.streak >= 2
        ? "hype"
        : paper.antiTiltActive
          ? "sad"
          : "idle";

  return (
    <div className={`min-h-full w-full overflow-x-clip ${tab === "wins" ? "bg-ink" : ""}`}>
      <div className="mx-auto w-full max-w-[440px] min-h-full relative overflow-x-clip">
        {tab !== "wins" && (
          <header className="px-4 sm:px-5 pt-4 pb-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setTab("cards")}
                  className="bg-transparent border-0 p-0 active:scale-95 transition-transform"
                  aria-label="Home"
                >
                  <Teddy size={46} mood={headerMood} />
                </button>
                <div>
                  <div className="font-display font-bold text-[22px] leading-none tracking-tight">
                    SnapPerp
                  </div>
                  <div className="text-[11.5px] text-muted font-extrabold mt-0.5">
                    {mode === "PAPER"
                      ? `Practice · $${paper.cashUsd.toFixed(0)} play USDC`
                      : "Live Hyperliquid · 3-DEX walls"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setSfxOn((s) => !s)}
                  title={sfxOn ? "Mute sounds" : "Enable sounds"}
                  className="w-9 h-9 rounded-full bg-white sticker-sm press flex items-center justify-center"
                >
                  {sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-muted" />}
                </button>
                <StreakPill streak={paper.streak} />
              </div>
            </div>

            {/* Secondary cute status chips row */}
            <div className="flex items-center gap-1.5 pt-2.5 overflow-x-auto no-scrollbar">
              <button
                onClick={() => setMode((m) => (m === "PAPER" ? "LIVE" : "PAPER"))}
                className={`chip press ${mode === "LIVE" ? "bg-aqua" : "bg-lilac"}`}
                title="Tap to switch Practice / Real USDC"
              >
                <Drop />
                {mode === "LIVE" ? "Hyperliquid L1" : "Practice $1k"}
              </button>

              {walletAddress ? (
                <button
                  onClick={() => setTab("wallet")}
                  className="chip bg-white font-mono text-[11px] press"
                >
                  {shortAddr(walletAddress)}
                </button>
              ) : (
                <button
                  onClick={handleConnectWallet}
                  disabled={busyAction === "connect"}
                  className="chip bg-white press"
                >
                  Connect
                </button>
              )}

              <button
                onClick={() => setTab("wallet")}
                className="chip bg-lemon ml-auto press"
              >
                {paper.xp.toLocaleString()} XP
              </button>
            </div>
          </header>
        )}

        <main className={tab === "wins" ? "" : "pt-1"}>
          {tab === "cards" && (
            <SwipeCardDeck
              markets={markets}
              mids={mids}
              loading={loadingWalls}
              mode={mode}
              riskUsd={riskUsd}
              setRiskUsd={setRiskUsd}
              busy={busySnap}
              onSnap={handleSnap}
              onRefresh={refreshWalls}
              onSwipeSound={() => playSfx("pop", sfxOn)}
            />
          )}

          {tab === "live" && (
            <LiveGuardView
              mode={mode}
              paperPositions={paper.openPositions}
              hlAccount={hlAccount}
              mids={mids}
              busyAction={busyAction}
              onLockPaperBe={handleLockPaperBe}
              onClosePaper={handleClosePaper}
              onLockRealBe={handleLockRealBe}
              onCloseReal={handleCloseReal}
              onFindWall={() => setTab("cards")}
              onOpenWins={() => setTab("wins")}
            />
          )}

          {tab === "wins" && (
            <WinsStudioView
              closedTrades={paper.closedTrades}
              streak={paper.streak}
              walletAddress={walletAddress}
              onFindWall={() => setTab("cards")}
            />
          )}

          {tab === "wallet" && (
            <WalletPlayView
              mode={mode}
              setMode={setMode}
              paper={paper}
              walletAddress={walletAddress}
              hlAccount={hlAccount}
              chainBalances={chainBalances}
              busyAction={busyAction}
              onConnectWallet={handleConnectWallet}
              onEnableOneTap={handleEnableOneTap}
              onBindReferral={handleBindReferral}
              onDepositRelay={handleDepositRelay}
              onDepositHlArb={handleDepositHlArb}
              onWithdrawHl={handleWithdrawHl}
              onRefreshBalances={async () => {
                if (walletAddress) {
                  await refreshAccountAndChains(walletAddress);
                  toast.success("Balances refreshed!");
                }
              }}
              onResetPaper={() => {
                setPaper(resetPaperPortfolio());
                playSfx("pop", sfxOn);
                toast("Fresh $1,000 play balance ready!");
              }}
              onGoCards={() => setTab("cards")}
            />
          )}
        </main>

        <BottomNav tab={tab} setTab={setTab} liveCount={liveCount} winsCount={winsCount} />

        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              border: "2.5px solid #16122B",
              boxShadow: "4px 4px 0 #16122B",
              borderRadius: 18,
              fontFamily: "Nunito, system-ui, sans-serif",
              fontWeight: 800,
              color: "#16122B",
              background: "#FFFFFF",
            },
          }}
        />
      </div>
    </div>
  );
}

export default App;
