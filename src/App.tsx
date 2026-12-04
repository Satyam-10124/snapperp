import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Toaster, toast } from "sonner";
import { Volume2, VolumeX } from "lucide-react";
import type { Address } from "viem";
import {
  buildScalpPlan,
  fetchLiveWallSnapshots,
  type ComputedScalpPlan,
  type MarketWallSnapshot,
} from "./lib/wall-scanner";
import {
  closeDbSnap,
  createDbSnap,
  fetchLeaderboard,
  fetchPublicSnap,
  fetchRecentGlobalSnaps,
  getOrCreateGuestId,
  lockDbSnapBe,
  resetDbPaper,
  syncDbSession,
  updateDbHandle,
  type DbSnapRecord,
  type DbUserProfile,
  type LeaderboardResponse,
  type SessionPayload,
} from "./lib/api";
import {
  bindSnapPerpReferrer,
  clearSessionAgent,
  closeRealHlPosition,
  DEFAULT_REFERRAL_CODE,
  enableOneTapTrading,
  executeRealHlScalp,
  fetchFastHlMids,
  fetchRealHlAccount,
  fetchRealHlFills,
  fetchRealTradeSettlement,
  ratchetRealStopToBreakeven,
  transferSpotToPerp,
  withdrawUsdcFromHyperliquid,
  type LiveHlAccountState,
  type LiveHlFill,
  type LiveHlPosition,
} from "./lib/hyperliquid";
import {
  connectInjectedWallet,
  connectWalletConnect,
  disconnectWalletSession,
  getDiscoveredWallets,
  initWalletDiscovery,
  restoreWalletSession,
  type ConnectedWalletSession,
  type DiscoveredWallet,
} from "./lib/wallet";
import {
  depositUsdcToHyperliquid,
  depositUsdcToLighterViaRelay,
  fetchUserChainBalances,
  type UserChainBalances,
} from "./lib/funds";
import { playSfx } from "./lib/sfx";
import Teddy, { type TeddyMood } from "./components/Teddy";
import BottomNav, { type AppTab } from "./components/BottomNav";
import { Drop, StreakPill, shortAddr, fmtPnl } from "./components/Bits";
import SwipeCardDeck from "./components/SwipeCardDeck";
import LiveGuardView from "./components/LiveGuardView";
import WinsStudioView from "./components/WinsStudioView";
import WalletPlayView from "./components/WalletPlayView";
import CandleChart from "./components/CandleChart";
import TradingTablesView from "./components/TradingTablesView";
import WalletConnectModal from "./components/WalletConnectModal";

const CONFETTI_COLORS = ["#3DDC97", "#FFE45C", "#97FCE4", "#FF7A7A", "#E4DBFF"];

export function App() {
  const [tab, setTab] = useState<AppTab>("cards");
  const [mode, setMode] = useState<"PAPER" | "LIVE">(() => {
    try {
      return localStorage.getItem("snapperp_mode_v1") === "LIVE" ? "LIVE" : "PAPER";
    } catch {
      return "PAPER";
    }
  });
  const [riskUsd, setRiskUsd] = useState<number>(2);
  const [sfxOn, setSfxOn] = useState<boolean>(true);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("HYPE");
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [sharedSnap, setSharedSnap] = useState<DbSnapRecord | null>(null);

  // Market wall feed
  const [markets, setMarkets] = useState<MarketWallSnapshot[]>([]);
  const [mids, setMids] = useState<Record<string, number>>({});
  const [loadingWalls, setLoadingWalls] = useState<boolean>(true);

  // SQLite DB-backed User Profile & Snaps
  const [dbUser, setDbUser] = useState<DbUserProfile | null>(null);
  const [openSnaps, setOpenSnaps] = useState<DbSnapRecord[]>([]);
  const [closedSnaps, setClosedSnaps] = useState<DbSnapRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);
  const [recentGlobalSnaps, setRecentGlobalSnaps] = useState<DbSnapRecord[]>([]);

  // Persistent Wallet Session (Injected / EIP-6963 / WalletConnect v2)
  const [walletSession, setWalletSession] = useState<ConnectedWalletSession | null>(null);
  const [discoveredWallets, setDiscoveredWallets] = useState<DiscoveredWallet[]>([]);
  const [connectModalOpen, setConnectModalOpen] = useState<boolean>(false);
  const [hlAccount, setHlAccount] = useState<LiveHlAccountState | null>(null);
  const [hlFills, setHlFills] = useState<LiveHlFill[]>([]);
  const [chainBalances, setChainBalances] = useState<UserChainBalances | null>(null);

  const [busySnap, setBusySnap] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const midsRef = useRef<Record<string, number>>({});
  const marketsRef = useRef<MarketWallSnapshot[]>([]);
  const openSnapsRef = useRef<DbSnapRecord[]>([]);
  const autoClosingIdsRef = useRef<Set<string>>(new Set());

  const walletAddress = walletSession?.address ?? null;
  const walletClient = walletSession?.walletClient ?? null;

  useEffect(() => {
    try {
      localStorage.setItem("snapperp_mode_v1", mode);
    } catch {
      // ignore
    }
  }, [mode]);

  const applySession = useCallback((sess: SessionPayload | null) => {
    if (!sess) return;
    setDbUser(sess.user);
    setOpenSnaps(sess.openSnaps);
    setClosedSnaps(sess.closedSnaps);
    openSnapsRef.current = sess.openSnaps;
  }, []);

  const refreshGlobalTables = useCallback(async () => {
    const [lb, rec] = await Promise.all([fetchLeaderboard(), fetchRecentGlobalSnaps()]);
    if (lb) setLeaderboard(lb);
    setRecentGlobalSnaps(rec);
  }, []);

  const refreshAccountAndChains = useCallback(async (addr: Address) => {
    const idxMap: Record<string, number> = {};
    for (const m of marketsRef.current) idxMap[m.symbol] = m.hlAssetIndex;
    const [hl, chains, fills] = await Promise.all([
      fetchRealHlAccount(addr, midsRef.current, idxMap).catch(() => null),
      fetchUserChainBalances(addr).catch(() => null),
      fetchRealHlFills(addr, 40).catch(() => []),
    ]);
    if (hl) {
      setHlAccount(hl);
      // Auto-reconcile any LIVE open snaps in SQLite DB that closed on-chain (TP hit, SL hit, or closed on HL UI!)
      const activeCoins = new Set(hl.positions.map((p) => p.coin));
      for (const s of openSnapsRef.current) {
        if (s.mode !== "LIVE" || s.status !== "OPEN") continue;
        if (activeCoins.has(s.symbol)) continue;
        // Wait at least 8 seconds after open before assuming L1 closed it
        if (Date.now() - s.openedAt < 8_000) continue;
        if (autoClosingIdsRef.current.has(s.id)) continue;
        autoClosingIdsRef.current.add(s.id);
        fetchRealTradeSettlement(addr, s.symbol, s.openedAt, s.entryPx, midsRef.current[s.symbol] || s.entryPx)
          .then((settle) =>
            closeDbSnap(s.id, settle.exitPx, settle.grossPnlUsd > 0 ? "TP_HIT" : "SL_HIT", {
              entryPxOverride: settle.entryPx,
              grossPnlUsd: settle.grossPnlUsd,
              feeUsd: settle.feeUsd,
              pnlUsdOverride: settle.netPnlUsd,
            })
          )
          .then((r) => {
            if (r) {
              applySession(r.session);
              refreshGlobalTables();
              if ((r.snap.grossPnlUsd ?? r.snap.pnlUsd) > 0) {
                playSfx("win", sfxOn);
                confetti({ particleCount: 90, spread: 80, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
                toast.success(`${s.symbol} L1 closed ${fmtPnl(r.snap.grossPnlUsd ?? r.snap.pnlUsd)}!`);
              }
            }
          })
          .finally(() => autoClosingIdsRef.current.delete(s.id));
      }
    }
    if (chains) setChainBalances(chains);
    setHlFills(fills);
  }, [applySession, refreshGlobalTables, sfxOn]);

  // Boot: Telegram expand, EIP-6963 discovery, silent wallet session restore (stays connected on refresh!), & DB sync
  useEffect(() => {
    window.Telegram?.WebApp?.ready?.();
    window.Telegram?.WebApp?.expand?.();

    const stopDiscovery = initWalletDiscovery((list) => setDiscoveredWallets(list));
    setDiscoveredWallets(getDiscoveredWallets());

    let refCode: string | null = null;
    try {
      const qs = new URLSearchParams(window.location.search);
      const ref = qs.get("ref");
      if (ref && /^[A-Za-z0-9_-]{2,20}$/.test(ref)) {
        refCode = ref.toUpperCase();
        localStorage.setItem("snapperp_ref_by", refCode);
      } else {
        refCode = localStorage.getItem("snapperp_ref_by");
      }
      const snapParam = qs.get("snap");
      if (snapParam) {
        fetchPublicSnap(snapParam).then((found) => {
          if (found) {
            setSharedSnap(found);
            setTab("wins");
          }
        });
      }
    } catch {
      // ignore
    }

    const guestId = getOrCreateGuestId();
    // Restore wallet session silently on page refresh BEFORE finalizing DB sync
    restoreWalletSession().then(async (restored) => {
      if (restored) {
        setWalletSession(restored);
        const synced = await syncDbSession({
          walletAddress: restored.address,
          guestId,
          referredBy: refCode,
        });
        applySession(synced);
        refreshAccountAndChains(restored.address);
      } else {
        const synced = await syncDbSession({ guestId, referredBy: refCode });
        applySession(synced);
      }
      refreshGlobalTables();
    });

    return () => stopDiscovery();
  }, [applySession, refreshAccountAndChains, refreshGlobalTables]);

  // Listen for live account switches / disconnects on active EIP-1193 provider (desktop or WalletConnect)
  useEffect(() => {
    if (!walletSession) return;
    const currentSession = walletSession;
    const prov = currentSession.provider;
    if (!prov?.on) return;

    const onAccountsChanged = async (accounts: unknown) => {
      const list = Array.isArray(accounts) ? (accounts as string[]) : [];
      if (!list.length) {
        setWalletSession(null);
        setHlAccount(null);
        setChainBalances(null);
        return;
      }
      const nextAddr = list[0] as Address;
      if (nextAddr.toLowerCase() === currentSession.address.toLowerCase()) return;
      const { createWalletClient, custom } = await import("viem");
      const { arbitrum } = await import("viem/chains");
      const nextSession: ConnectedWalletSession = {
        ...currentSession,
        address: nextAddr,
        walletClient: createWalletClient({
          account: nextAddr,
          chain: arbitrum,
          transport: custom(prov as any),
        }),
      };
      setWalletSession(nextSession);
      const synced = await syncDbSession({
        walletAddress: nextAddr,
        guestId: getOrCreateGuestId(),
      });
      applySession(synced);
      refreshAccountAndChains(nextAddr);
      toast(`Switched wallet to ${shortAddr(nextAddr)}`);
    };

    const onDisconnect = () => {
      setWalletSession(null);
      setHlAccount(null);
      setChainBalances(null);
    };

    prov.on("accountsChanged", onAccountsChanged);
    prov.on("disconnect", onDisconnect);
    return () => {
      prov.removeListener?.("accountsChanged", onAccountsChanged);
      prov.removeListener?.("disconnect", onDisconnect);
    };
  }, [walletSession, applySession, refreshAccountAndChains]);

  const pxDecimalsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of markets) map[m.symbol] = m.pxDecimals;
    return map;
  }, [markets]);

  // Live 3-DEX wall scanner + auto-TP / auto-SL / auto-BE+ ratchet tick for PAPER snaps in SQLite DB
  const refreshWalls = useCallback(async () => {
    try {
      const snap = await fetchLiveWallSnapshots();
      setMarkets(snap.markets);
      setMids(snap.mids);
      marketsRef.current = snap.markets;
      midsRef.current = snap.mids;

      if (snap.markets.length > 0) {
        setSelectedSymbol((cur) =>
          snap.markets.some((m) => m.symbol === cur) ? cur : snap.markets[0].symbol
        );
      }

      for (const pos of openSnapsRef.current) {
        if (pos.mode !== "PAPER" || pos.status !== "OPEN") continue;
        if (autoClosingIdsRef.current.has(pos.id)) continue;
        const px = snap.mids[pos.symbol];
        if (!px) continue;
        const isLong = pos.side === "LONG";

        if (!pos.beLocked && ((isLong && px >= pos.beTriggerPx) || (!isLong && px <= pos.beTriggerPx))) {
          autoClosingIdsRef.current.add(pos.id);
          lockDbSnapBe(pos.id)
            .then((r) => {
              if (r) {
                applySession(r.session);
                playSfx("ratchet", sfxOn);
                toast.success(`${pos.symbol} auto-ratcheted to BE+ 🔒`);
              }
            })
            .finally(() => autoClosingIdsRef.current.delete(pos.id));
          continue;
        }

        const hitTp = isLong ? px >= pos.tpPx : px <= pos.tpPx;
        const hitSl = isLong ? px <= pos.slPx : px >= pos.slPx;
        if (hitTp || hitSl) {
          autoClosingIdsRef.current.add(pos.id);
          const exitPx = hitTp ? pos.tpPx : pos.slPx;
          const reason = hitTp ? "TP_HIT" : pos.beLocked ? "BE_RATCHET" : "SL_HIT";
          closeDbSnap(pos.id, exitPx, reason)
            .then((r) => {
              if (r) {
                applySession(r.session);
                refreshGlobalTables();
                if (r.snap.pnlUsd > 0) {
                  playSfx("win", sfxOn);
                  confetti({ particleCount: 90, spread: 80, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
                  toast.success(`${pos.symbol} hit target! +$${r.snap.pnlUsd.toFixed(2)} 🧸✨`);
                  setSelectedReceiptId(r.snap.id);
                  setTab("wins");
                } else {
                  playSfx("loss", sfxOn);
                  toast(`${pos.symbol} closed (${r.snap.pnlUsd >= 0 ? "+" : "-"}$${Math.abs(r.snap.pnlUsd).toFixed(2)}). Next wall!`);
                }
              }
            })
            .finally(() => autoClosingIdsRef.current.delete(pos.id));
        }
      }
    } catch {
      // keep previous snapshot
    } finally {
      setLoadingWalls(false);
    }
  }, [applySession, refreshGlobalTables, sfxOn]);

  useEffect(() => {
    refreshWalls();
    const id = window.setInterval(refreshWalls, 6000);
    return () => window.clearInterval(id);
  }, [refreshWalls]);

  // Fast 2-second real-time Hyperliquid price feed so TradingView candles & Live uPnL tick continuously!
  useEffect(() => {
    const id = window.setInterval(async () => {
      const fast = await fetchFastHlMids();
      if (!fast) return;
      midsRef.current = { ...midsRef.current, ...fast };
      setMids((prev) => ({ ...prev, ...fast }));
    }, 2000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(refreshGlobalTables, 20_000);
    return () => window.clearInterval(id);
  }, [refreshGlobalTables]);

  // Poll real balances while wallet connected
  useEffect(() => {
    if (!walletAddress) return;
    refreshAccountAndChains(walletAddress);
    const id = window.setInterval(() => refreshAccountAndChains(walletAddress), 12_000);
    return () => window.clearInterval(id);
  }, [walletAddress, refreshAccountAndChains]);

  async function finalizeWalletConnect(session: ConnectedWalletSession) {
    setWalletSession(session);
    setConnectModalOpen(false);
    playSfx("pop", sfxOn);
    const guestId = getOrCreateGuestId();
    const ref = localStorage.getItem("snapperp_ref_by");
    const synced = await syncDbSession({
      walletAddress: session.address,
      guestId,
      referredBy: ref,
    });
    applySession(synced);
    toast.success(`Connected ${session.walletName} (${shortAddr(session.address)})!`);
    await Promise.all([refreshAccountAndChains(session.address), refreshGlobalTables()]);
  }

  async function handleSelectInjected(wallet?: DiscoveredWallet) {
    setBusyAction("connect");
    try {
      const sess = await connectInjectedWallet(wallet);
      await finalizeWalletConnect(sess);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Wallet connection cancelled");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSelectWalletConnect() {
    setBusyAction("connect");
    try {
      const sess = await connectWalletConnect();
      await finalizeWalletConnect(sess);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "WalletConnect cancelled");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDisconnectWallet() {
    if (walletAddress) clearSessionAgent(walletAddress);
    await disconnectWalletSession(walletSession);
    setWalletSession(null);
    setHlAccount(null);
    setChainBalances(null);
    setMode("PAPER");
    const synced = await syncDbSession({ guestId: getOrCreateGuestId() });
    applySession(synced);
    toast("Wallet disconnected cleanly.");
  }

  async function handleSaveHandle(newHandle: string) {
    if (!dbUser) return;
    try {
      const updated = await updateDbHandle(dbUser.id, newHandle);
      applySession(updated);
      refreshGlobalTables();
      toast.success(`Handle updated to ${updated.user.handle}!`);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Invalid handle");
      throw e;
    }
  }

  async function handleEnableOneTap() {
    if (!walletClient || !walletAddress) {
      setConnectModalOpen(true);
      return;
    }
    setBusyAction("onetap");
    try {
      const needsBuilder = !hlAccount?.builderApproved;
      await enableOneTapTrading(walletClient, walletAddress, needsBuilder);
      playSfx("win", sfxOn);
      confetti({ particleCount: 65, spread: 70, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
      toast.success("1-Tap trading armed & saved across reloads!");
      await refreshAccountAndChains(walletAddress);
      setMode("LIVE");
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "1-Tap approval cancelled");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleTransferSpotToPerp(amountUsd: number) {
    if (!walletClient || !walletAddress) {
      setConnectModalOpen(true);
      return;
    }
    setBusyAction("spot2perp");
    try {
      await transferSpotToPerp(walletClient, amountUsd);
      playSfx("win", sfxOn);
      toast.success(`Moved $${amountUsd.toFixed(2)} USDC from Spot → Perps!`);
      await refreshAccountAndChains(walletAddress);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Spot-to-Perps transfer failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleBindReferral() {
    if (!walletClient) {
      setConnectModalOpen(true);
      return;
    }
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
    if (!walletAddress || !walletSession?.provider) {
      setConnectModalOpen(true);
      return;
    }
    setBusyAction("deposit");
    try {
      const { txHash, feeUsd } = await depositUsdcToLighterViaRelay(
        walletSession.provider,
        walletAddress,
        originChain,
        amountUsd,
        destination
      );
      playSfx("win", sfxOn);
      toast.success(
        `Deposited $${amountUsd} → ${destination === "lighter" ? "Lighter" : "Hyperliquid"} (~$${feeUsd} fee) · tx ${txHash.slice(0, 8)}…`
      );
      setTimeout(() => refreshAccountAndChains(walletAddress), 5000);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Relay deposit failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDepositHlArb(amountUsd: number) {
    if (!walletClient || !walletAddress || !walletSession?.provider) {
      setConnectModalOpen(true);
      return;
    }
    setBusyAction("deposit");
    try {
      const hash = await depositUsdcToHyperliquid(
        walletSession.provider,
        walletClient,
        walletAddress,
        amountUsd
      );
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
    if (!walletClient || !walletAddress) {
      setConnectModalOpen(true);
      return;
    }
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

  // Execute scalp (Practice or Real Hyperliquid L1) + persist into SQLite DB!
  async function handleSnap(plan: ComputedScalpPlan) {
    if (busySnap) return;
    setBusySnap(true);
    try {
      let activeUser = dbUser;
      if (!activeUser) {
        const s = await syncDbSession({ walletAddress, guestId: getOrCreateGuestId() });
        applySession(s);
        activeUser = s?.user || null;
      }

      if (mode === "PAPER") {
        const paperOpens = openSnaps.filter((s) => s.mode === "PAPER");
        if (paperOpens.length >= 3) {
          toast("Ted can guard up to 3 practice scalps at once — close one first!");
          setTab("live");
          return;
        }
        if (activeUser) {
          const res = await createDbSnap(activeUser.id, {
            symbol: plan.market.symbol,
            side: plan.market.side,
            mode: "PAPER",
            size: plan.size,
            notionalUsd: plan.notionalUsd,
            entryPx: plan.entryPx,
            slPx: plan.slPx,
            tpPx: plan.tpPx,
            beTriggerPx: plan.beTriggerPx,
            riskUsd: plan.riskUsd,
            vibeTag: plan.market.vibeTag,
          });
          if (res) applySession(res.session);
        }
        playSfx("snap", sfxOn);
        confetti({ particleCount: 70, spread: 72, origin: { y: 0.76 }, colors: CONFETTI_COLORS });
        toast.success(`Snapped ${plan.market.side} ${plan.market.symbol} (Practice)!`);
        refreshGlobalTables();
        setTab("live");
      } else {
        if (!walletClient || !walletAddress) {
          toast("Connect your wallet to trade real USDC!");
          setConnectModalOpen(true);
          return;
        }
        if ((hlAccount?.accountValue ?? 0) < 1.5) {
          toast("Fund your Hyperliquid balance first (or switch to Practice)!");
          setTab("wallet");
          return;
        }
        if (!hlAccount?.oneTapEnabled) {
          toast("Sync 1-Tap Scalping in Wallet tab so Ted can fire instant brackets!");
          setTab("wallet");
          return;
        }
        const fillRes = await executeRealHlScalp(
          walletClient,
          walletAddress,
          plan,
          Boolean(hlAccount?.builderApproved)
        );
        if (activeUser) {
          const actualNotional = Number((fillRes.filledSz * fillRes.avgPx).toFixed(2));
          const res = await createDbSnap(activeUser.id, {
            symbol: plan.market.symbol,
            side: plan.market.side,
            mode: "LIVE",
            size: fillRes.filledSz,
            notionalUsd: actualNotional || plan.notionalUsd,
            entryPx: fillRes.avgPx,
            slPx: plan.slPx,
            tpPx: plan.tpPx,
            beTriggerPx: plan.beTriggerPx,
            riskUsd: plan.riskUsd,
            vibeTag: plan.market.vibeTag,
            txHash: fillRes.statusText.slice(0, 100),
          });
          if (res) applySession(res.session);
        }
        playSfx("snap", sfxOn);
        confetti({ particleCount: 85, spread: 80, origin: { y: 0.75 }, colors: CONFETTI_COLORS });
        toast.success(`LIVE ${plan.market.side} ${plan.market.symbol} filled @ $${fillRes.avgPx}!`);
        await Promise.all([refreshAccountAndChains(walletAddress), refreshGlobalTables()]);
        setTab("live");
      }
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Order failed");
    } finally {
      setBusySnap(false);
    }
  }

  async function handleLockPaperBe(id: string) {
    const r = await lockDbSnapBe(id);
    if (r) {
      applySession(r.session);
      playSfx("ratchet", sfxOn);
      toast.success("Stop ratcheted to Breakeven+ 🔒");
    }
  }

  async function handleClosePaper(id: string, exitPx: number) {
    const r = await closeDbSnap(id, exitPx, "MANUAL");
    if (r) {
      applySession(r.session);
      refreshGlobalTables();
      if (r.snap.pnlUsd > 0) {
        playSfx("win", sfxOn);
        confetti({ particleCount: 95, spread: 82, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
        toast.success(`Banked +$${r.snap.pnlUsd.toFixed(2)}! Receipt saved in DB 🧸`);
        setSharedSnap(null);
        setSelectedReceiptId(r.snap.id);
        setTab("wins");
      } else {
        playSfx("loss", sfxOn);
        toast(`Closed ${r.snap.pnlUsd >= 0 ? "+" : "-"}$${Math.abs(r.snap.pnlUsd).toFixed(2)}. Ted says: next wall.`);
      }
    }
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
      const { avgExitPx } = await closeRealHlPosition(
        walletClient,
        walletAddress,
        pos,
        pxDecimalsMap[pos.coin] ?? 2
      );
      const matching = openSnaps.find((s) => s.mode === "LIVE" && s.symbol === pos.coin);
      const settle = await fetchRealTradeSettlement(
        walletAddress,
        pos.coin,
        matching?.openedAt || Date.now() - 300_000,
        pos.entryPx,
        avgExitPx
      );
      if (matching) {
        const closed = await closeDbSnap(matching.id, settle.exitPx, "MANUAL", {
          entryPxOverride: settle.entryPx,
          grossPnlUsd: settle.grossPnlUsd,
          feeUsd: settle.feeUsd,
          pnlUsdOverride: settle.netPnlUsd,
        });
        if (closed) {
          applySession(closed.session);
          setSharedSnap(null);
          setSelectedReceiptId(closed.snap.id);
        }
      }
      const win = settle.grossPnlUsd > 0;
      playSfx(win ? "win" : "loss", sfxOn);
      if (win) {
        confetti({ particleCount: 95, spread: 80, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
        setTab("wins");
      }
      toast.success(
        `Closed ${pos.coin} @ $${settle.exitPx} · ${fmtPnl(settle.grossPnlUsd)} gross (${fmtPnl(settle.netPnlUsd)} net)`
      );
      await Promise.all([refreshAccountAndChains(walletAddress), refreshGlobalTables()]);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Close failed");
    } finally {
      setBusyAction(null);
    }
  }

  const paperOpens = openSnaps.filter((s) => s.mode === "PAPER");
  const liveCount = mode === "PAPER" ? paperOpens.length : hlAccount?.positions.length || 0;
  const winsCount = closedSnaps.filter((t) => t.pnlUsd > 0).length;

  const activeMarket = useMemo(() => {
    const found = markets.find((m) => m.symbol === selectedSymbol) || markets[0] || null;
    if (!found) return null;
    const livePx = mids[found.symbol] || found.livePx;
    return { ...found, livePx };
  }, [markets, selectedSymbol, mids]);

  const activeChartPlan = useMemo(() => {
    if (!activeMarket) return null;
    const maxCap =
      mode === "LIVE" && hlAccount?.accountValue
        ? Math.max(12, hlAccount.accountValue * Math.min(activeMarket.maxLeverage || 10, 8) * 0.85)
        : undefined;
    return buildScalpPlan(activeMarket, riskUsd, maxCap);
  }, [activeMarket, riskUsd, mode, hlAccount?.accountValue]);

  const headerMood: TeddyMood =
    liveCount > 0
      ? "guard"
      : (dbUser?.streak ?? 0) >= 2
        ? "hype"
        : dbUser?.antiTilt
          ? "sad"
          : "idle";

  const isMobileWinsDark = tab === "wins";

  return (
    <div className={`min-h-full w-full overflow-x-clip ${isMobileWinsDark ? "bg-ink lg:bg-transparent" : ""}`}>
      <div className="mx-auto w-full max-w-[440px] lg:max-w-[1220px] min-h-full relative overflow-x-clip lg:px-6 lg:pb-10">
        {/* Global Neo-Cute Header */}
        <header
          className={`px-4 sm:px-5 lg:px-0 pt-4 pb-2 ${
            isMobileWinsDark ? "hidden lg:block" : "block"
          }`}
        >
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
                <div className="font-display font-bold text-[22px] leading-none tracking-tight flex items-center gap-2">
                  SnapPerp
                  <span className="hidden sm:inline-block text-[10px] font-black px-2 py-0.5 rounded-full bg-aqua border-2 border-ink">
                    LIVE 3-DEX
                  </span>
                </div>
                <div className="text-[11.5px] text-muted font-extrabold mt-0.5">
                  {mode === "PAPER"
                    ? `${dbUser?.handle || "Practice"} · $${(dbUser?.paperCash ?? 1000).toFixed(0)} play USDC`
                    : `${dbUser?.handle || "Live"} · HL $${(hlAccount?.accountValue ?? 0).toFixed(2)}`}
                </div>
              </div>
            </div>

            {/* Desktop Center Nav Pills */}
            <div className="hidden lg:flex items-center gap-1.5 bg-white p-1.5 rounded-full border-[2.5px] border-ink shadow-[4px_4px_0_#16122b]">
              {[
                { id: "cards" as const, label: "Cards" },
                { id: "live" as const, label: liveCount > 0 ? `Live (${liveCount})` : "Live" },
                { id: "wins" as const, label: "Receipts" },
                { id: "wallet" as const, label: "Wallet & Funds" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-4 py-1.5 rounded-full font-display font-bold text-sm transition-colors ${
                    tab === t.id ? "bg-lemon text-ink border-2 border-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSfxOn((s) => !s)}
                title={sfxOn ? "Mute sounds" : "Enable sounds"}
                className="w-9 h-9 rounded-full bg-white sticker-sm press flex items-center justify-center"
              >
                {sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-muted" />}
              </button>
              <StreakPill streak={dbUser?.streak ?? 0} />
            </div>
          </div>

          {/* Status Chips Bar */}
          <div className="flex items-center gap-1.5 pt-2.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setMode((m) => (m === "PAPER" ? "LIVE" : "PAPER"))}
              className={`chip press ${mode === "LIVE" ? "bg-aqua" : "bg-lilac"}`}
              title="Tap to switch Practice / Real USDC"
            >
              <Drop />
              {mode === "LIVE"
                ? `HL $${(hlAccount?.accountValue ?? 0).toFixed(2)}`
                : "Practice $1k"}
            </button>

            {walletAddress ? (
              <button onClick={() => setTab("wallet")} className="chip bg-white font-mono text-[11px] press">
                {shortAddr(walletAddress)}
              </button>
            ) : (
              <button
                onClick={() => setConnectModalOpen(true)}
                disabled={busyAction === "connect"}
                className="chip bg-white press"
              >
                Connect
              </button>
            )}

            <button onClick={() => setTab("wallet")} className="chip bg-lemon ml-auto press">
              {(dbUser?.xp ?? 120).toLocaleString()} XP
            </button>
          </div>
        </header>

        {/* Responsive 2-Column Desktop Studio / Single-Column Mobile App */}
        <main className="lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:gap-6 lg:items-start lg:pt-2">
          <section className="min-w-0">
            {(tab === "cards" || tab === "tables") && (
              <>
                <div className={tab === "tables" ? "hidden lg:block" : "block"}>
                  <SwipeCardDeck
                    markets={markets}
                    selectedSymbol={selectedSymbol}
                    onSelectSymbol={setSelectedSymbol}
                    mids={mids}
                    loading={loadingWalls}
                    mode={mode}
                    liveAccountValue={hlAccount?.accountValue}
                    riskUsd={riskUsd}
                    setRiskUsd={setRiskUsd}
                    busy={busySnap}
                    onSnap={handleSnap}
                    onRefresh={refreshWalls}
                    onSwipeSound={() => playSfx("pop", sfxOn)}
                  />
                </div>
                {tab === "tables" && (
                  <div className="lg:hidden pt-1">
                    <TradingTablesView
                      markets={markets}
                      selectedSymbol={selectedSymbol}
                      myOpenSnaps={openSnaps}
                      myClosedSnaps={closedSnaps}
                      hlFills={hlFills}
                      recentGlobalSnaps={recentGlobalSnaps}
                      leaderboard={leaderboard}
                      userRefCode={dbUser?.refCode || "SNAPPERP"}
                      onSelectCoin={(sym) => {
                        setSelectedSymbol(sym);
                        setTab("cards");
                      }}
                      onOpenReceipt={(s) => {
                        setSharedSnap(null);
                        setSelectedReceiptId(s.id);
                        setTab("wins");
                      }}
                      onRefreshTables={() => {
                        refreshWalls();
                        refreshGlobalTables();
                      }}
                    />
                  </div>
                )}
              </>
            )}

            {tab === "live" && (
              <LiveGuardView
                mode={mode}
                paperPositions={paperOpens}
                hlAccount={hlAccount}
                mids={mids}
                pxDecimalsMap={pxDecimalsMap}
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
                closedTrades={closedSnaps}
                selectedReceiptId={selectedReceiptId}
                sharedSnap={sharedSnap}
                onClearSharedSnap={() => {
                  setSharedSnap(null);
                  window.history.replaceState({}, "", "/");
                }}
                user={dbUser}
                onFindWall={() => setTab("cards")}
              />
            )}

            {tab === "wallet" && (
              <WalletPlayView
                mode={mode}
                setMode={setMode}
                user={dbUser}
                closedSnaps={closedSnaps}
                walletAddress={walletAddress}
                walletName={walletSession?.walletName ?? null}
                hlAccount={hlAccount}
                chainBalances={chainBalances}
                busyAction={busyAction}
                onSaveHandle={handleSaveHandle}
                onOpenConnectModal={() => setConnectModalOpen(true)}
                onDisconnectWallet={handleDisconnectWallet}
                onEnableOneTap={handleEnableOneTap}
                onTransferSpotToPerp={handleTransferSpotToPerp}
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
                onResetPaper={async () => {
                  if (dbUser) {
                    const s = await resetDbPaper(dbUser.id);
                    applySession(s);
                    playSfx("pop", sfxOn);
                    toast("Fresh $1,000 play balance ready!");
                  }
                }}
                onGoCards={() => setTab("cards")}
              />
            )}
          </section>

          <aside className="hidden lg:flex flex-col gap-4 min-w-0 pt-2">
            {activeMarket && activeChartPlan && (
              <CandleChart
                symbol={activeMarket.symbol}
                pxDecimals={activeMarket.pxDecimals}
                livePx={activeMarket.livePx}
                entryPx={activeChartPlan.entryPx}
                slPx={activeChartPlan.slPx}
                tpPx={activeChartPlan.tpPx}
                side={activeMarket.side}
              />
            )}

            <TradingTablesView
              markets={markets}
              selectedSymbol={selectedSymbol}
              myOpenSnaps={openSnaps}
              myClosedSnaps={closedSnaps}
              hlFills={hlFills}
              recentGlobalSnaps={recentGlobalSnaps}
              leaderboard={leaderboard}
              userRefCode={dbUser?.refCode || "SNAPPERP"}
              onSelectCoin={(sym) => {
                setSelectedSymbol(sym);
                if (tab !== "cards") setTab("cards");
              }}
              onOpenReceipt={(s) => {
                setSharedSnap(null);
                setSelectedReceiptId(s.id);
                setTab("wins");
              }}
              onRefreshTables={() => {
                refreshWalls();
                refreshGlobalTables();
              }}
              compact
            />
          </aside>
        </main>

        <BottomNav tab={tab} setTab={setTab} liveCount={liveCount} winsCount={winsCount} />

        <WalletConnectModal
          open={connectModalOpen}
          onClose={() => setConnectModalOpen(false)}
          discoveredWallets={discoveredWallets}
          busy={busyAction === "connect"}
          onSelectInjected={handleSelectInjected}
          onSelectWalletConnect={handleSelectWalletConnect}
        />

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
