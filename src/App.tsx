import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Toaster, toast } from "sonner";
import { Volume2, VolumeX } from "lucide-react";
import type { Address } from "viem";
import {
  buildScalpPlan,
  fetchLiveWallSnapshots,
  type ComputedScalpPlan,
  type MacroRegimeSnapshot,
  type MarketWallSnapshot,
} from "./lib/wall-scanner";
import {
  closeDbSnap,
  clearSessionToken,
  createDbSnap,
  fetchLoginMessage,
  fetchLeaderboard,
  fetchPublicSnap,
  fetchRecentGlobalSnaps,
  getOrCreateGuestId,
  lockDbSnapBe,
  resetDbPaper,
  sessionIsWallet,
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
  fetchRealHlLifetimeStats,
  fetchRealTradeSettlement,
  ratchetRealStopToBreakeven,
  transferSpotToPerp,
  withdrawUsdcFromHyperliquid,
  type LiveHlAccountState,
  type LiveHlFill,
  type LiveHlLifetimeStats,
  type LiveHlPosition,
} from "./lib/hyperliquid";
import {
  clearLighterCreds,
  closeRealLighterPosition,
  executeRealLighterScalp,
  fetchLiveLighterAccount,
  loadLighterCreds,
  ratchetRealLighterBe,
  saveLighterCreds,
  type LighterCredentials,
  type LiveLighterAccountState,
  type LiveLighterPosition,
} from "./lib/lighter";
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
import { StreakPill, shortAddr, fmtPnl } from "./components/Bits";
import SwipeCardDeck from "./components/SwipeCardDeck";
import LiveGuardView from "./components/LiveGuardView";
import WinsStudioView from "./components/WinsStudioView";
import WalletPlayView from "./components/WalletPlayView";
import CandleChart from "./components/CandleChart";
import TradingTablesView from "./components/TradingTablesView";
import WalletConnectModal from "./components/WalletConnectModal";
import PrivySyncBridge, { type PrivyBridgeControls } from "./components/PrivySyncBridge";
import { LevelChip, XpWatcher } from "./components/GameHUD";
import { StickerBook, TalkingTed, ThemeToggle, useTheme } from "./components/CuteBits";
import { LeagueCard, liveDayStreak } from "./components/TodayBits";
import { FreshSnaps, SnapMoment, TealHero, tedLine } from "./components/TedWorld";
import { Pip } from "./components/HoodieTed";
import HoneyPots from "./components/HoneyPots";
import { winsToday as countWinsToday } from "./components/HabitBits";
import Onboarding, { needsOnboarding } from "./components/Onboarding";
import { PRACTICE_WINS_TO_UNLOCK, TiltPause, lessonFor, practiceWins, tiltPauseUntil } from "./components/HabitBits";
import { outfitForLevel } from "./components/Teddy";
import { getLevelInfo } from "./lib/paper-engine";

const CONFETTI_COLORS = ["#3DDC97", "#FFE45C", "#97FCE4", "#FF7A7A", "#E4DBFF"];
const HAS_PRIVY = Boolean(import.meta.env.VITE_PRIVY_APP_ID);
// Toasts: top-right on desktop (clear of the nav pills), top-center on phones (clear of the snap button).
const IS_DESKTOP = typeof window !== "undefined" && window.matchMedia?.("(min-width: 1024px)").matches;

export function App() {
  const [tab, setTab] = useState<AppTab>("cards");
  const [mode, setMode] = useState<"PAPER" | "LIVE">(() => {
    try {
      return localStorage.getItem("snapperp_mode_v1") === "LIVE" ? "LIVE" : "PAPER";
    } catch {
      return "PAPER";
    }
  });
  const modeRef = useRef(mode);
  modeRef.current = mode;
  // Phones: start with the chart folded so the card and Snap button sit on the first screen. Choice is remembered.
  const [liveVenue, setLiveVenue] = useState<"lighter" | "hyperliquid">(() => {
    try {
      return localStorage.getItem("snapperp_live_venue_v1") === "hyperliquid"
        ? "hyperliquid"
        : "lighter";
    } catch {
      return "lighter";
    }
  });
  const [riskUsd, setRiskUsd] = useState<number>(2);
  const [sfxOn, setSfxOn] = useState<boolean>(true);
  const { theme, toggle: toggleTheme } = useTheme();
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => needsOnboarding());
  const [tiltPause, setTiltPause] = useState<{ until: number; plan: ComputedScalpPlan } | null>(null);
  const tiltOverrideUntilRef = useRef(0);
  const [snapMoment, setSnapMoment] = useState<{ symbol: string; side: "LONG" | "SHORT"; real: boolean } | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("HYPE");
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [sharedSnap, setSharedSnap] = useState<DbSnapRecord | null>(null);

  // Market wall feed (5-Pillar Quant v5.1 · Instant Warm Cache Paint <50ms!)
  const [markets, setMarkets] = useState<MarketWallSnapshot[]>(() => {
    try {
      const raw = localStorage.getItem("snapperp_walls_cache_v5");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.markets)) return parsed.markets;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [macro, setMacro] = useState<MacroRegimeSnapshot | undefined>(() => {
    try {
      const raw = localStorage.getItem("snapperp_walls_cache_v5");
      if (raw) return JSON.parse(raw)?.macro;
    } catch {
      // ignore
    }
    return undefined;
  });
  const [mids, setMids] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem("snapperp_walls_cache_v5");
      if (raw) return JSON.parse(raw)?.mids || {};
    } catch {
      // ignore
    }
    return {};
  });
  const [loadingWalls, setLoadingWalls] = useState<boolean>(markets.length === 0);
  const [showMobileChart, setShowMobileChart] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("snapperp_mobile_chart_v1");
      if (saved === "1" || saved === "0") return saved === "1";
    } catch {
      /* ignore */
    }
    return window.innerHeight >= 900;
  });
  useEffect(() => {
    try {
      localStorage.setItem("snapperp_mobile_chart_v1", showMobileChart ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [showMobileChart]);

  // SQLite DB-backed User Profile & Snaps
  const [dbUser, setDbUser] = useState<DbUserProfile | null>(null);
  const sessionRef = useRef<SessionPayload | null>(null);
  const [openSnaps, setOpenSnaps] = useState<DbSnapRecord[]>([]);
  const [closedSnaps, setClosedSnaps] = useState<DbSnapRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);
  const [recentGlobalSnaps, setRecentGlobalSnaps] = useState<DbSnapRecord[]>([]);

  // Unified Wallet Session (Privy + Injected / EIP-6963 + WalletConnect v2)
  const [walletSession, setWalletSession] = useState<ConnectedWalletSession | null>(null);
  const [privyControls, setPrivyControls] = useState<PrivyBridgeControls | null>(null);
  const [discoveredWallets, setDiscoveredWallets] = useState<DiscoveredWallet[]>([]);
  const [connectModalOpen, setConnectModalOpen] = useState<boolean>(false);

  // Real Money Exchange Accounts (Hyperliquid Unified + Lighter 0% Fee + On-chain USDC)
  const [hlAccount, setHlAccount] = useState<LiveHlAccountState | null>(null);
  const [hlFills, setHlFills] = useState<LiveHlFill[]>([]);
  const [hlLifetime, setHlLifetime] = useState<LiveHlLifetimeStats | null>(null);
  const [lighterAccount, setLighterAccount] = useState<LiveLighterAccountState | null>(null);
  const [lighterCreds, setLighterCreds] = useState<LighterCredentials | null>(null);
  const [chainBalances, setChainBalances] = useState<UserChainBalances | null>(null);
  const userPickedVenueRef = useRef<boolean>(false);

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

  useEffect(() => {
    try {
      localStorage.setItem("snapperp_live_venue_v1", liveVenue);
    } catch {
      // ignore
    }
  }, [liveVenue]);

  // Load user's browser-local Lighter 0%-fee trading key whenever wallet changes
  useEffect(() => {
    setLighterCreds(loadLighterCreds(walletAddress));
  }, [walletAddress]);

  const applySession = useCallback((sess: SessionPayload | null) => {
    if (!sess) return;
    setDbUser(sess.user);
    setOpenSnaps(sess.openSnaps);
    setClosedSnaps(sess.closedSnaps);
    openSnapsRef.current = sess.openSnaps;
    sessionRef.current = sess;
  }, []);

  /**
   * Prove wallet ownership once (free signature, no gas), then the server issues a 30-day session.
   * Returns true when the session belongs to this wallet. Never throws.
   */
  const ensureWalletSession = useCallback(
    async (ws: ConnectedWalletSession, opts: { silent?: boolean } = {}): Promise<boolean> => {
      if (sessionIsWallet(sessionRef.current, ws.address)) return true;
      try {
        const message = await fetchLoginMessage(ws.address);
        const signature = await ws.walletClient.signMessage({ account: ws.address as Address, message });
        const synced = await syncDbSession({
          walletAddress: ws.address,
          signature,
          referredBy: localStorage.getItem("snapperp_ref_by"),
        });
        if (!synced || !sessionIsWallet(synced, ws.address)) throw new Error("Sign-in failed");
        applySession(synced);
        return true;
      } catch (e: unknown) {
        if (!opts.silent) {
          const msg = (e as Error)?.message || "";
          toast(/reject|denied|cancel/i.test(msg) ? "Sign-in skipped. Practice still works." : "Wallet sign-in failed, try again.", {
            description: "Signing is free and can't move funds. It keeps your real-trade history yours.",
          });
        }
        return false;
      }
    },
    [applySession]
  );

  // Strict dataset separation: Leaderboard & Live Tape always fetch ONLY the active mode's dataset!
  const refreshGlobalTables = useCallback(
    async (targetMode: "PAPER" | "LIVE" = mode) => {
      const [lb, rec] = await Promise.all([
        fetchLeaderboard(targetMode),
        fetchRecentGlobalSnaps(targetMode),
      ]);
      if (lb) setLeaderboard(lb);
      setRecentGlobalSnaps(rec);
    },
    [mode]
  );

  // Immediately re-fetch isolated leaderboard/tape whenever user switches between Practice & Real Mode
  useEffect(() => {
    refreshGlobalTables(mode);
  }, [mode, refreshGlobalTables]);

  const refreshAccountAndChains = useCallback(
    async (addr: Address) => {
      const idxMap: Record<string, number> = {};
      for (const m of marketsRef.current) idxMap[m.symbol] = m.hlAssetIndex;
      const [hl, lt, chains, lifetime] = await Promise.all([
        fetchRealHlAccount(addr, midsRef.current, idxMap).catch(() => null),
        fetchLiveLighterAccount(addr).catch(() => null),
        fetchUserChainBalances(addr).catch(() => null),
        fetchRealHlLifetimeStats(addr).catch(() => null),
      ]);
      if (lt) setLighterAccount(lt);

      // Smart Auto-DEX Selection: if user hasn't manually picked a venue, auto-select whichever DEX actually has funds!
      if (!userPickedVenueRef.current) {
        const hlFree = hl?.accountValue ?? 0;
        const ltFree = lt?.available ?? chains?.lighterAvailable ?? 0;
        if (hlFree >= 1.5 && ltFree < 1) setLiveVenue("hyperliquid");
        else if (ltFree >= 1.5 && hlFree < 1) setLiveVenue("lighter");
      }

      if (hl) {
        setHlAccount(hl);
        const activeCoins = new Set(hl.positions.map((p) => p.coin));
        for (const s of openSnapsRef.current) {
          if (s.mode !== "LIVE" || s.venue === "lighter" || s.status !== "OPEN") continue;
          if (activeCoins.has(s.symbol)) continue;
          if (Date.now() - s.openedAt < 8_000) continue;
          if (autoClosingIdsRef.current.has(s.id)) continue;
          autoClosingIdsRef.current.add(s.id);
          // Server settles from Hyperliquid fills; if fills aren't indexed yet it returns 409 and we retry next poll.
          closeDbSnap(s.id, midsRef.current[s.symbol] || s.entryPx, "MANUAL")
            .then((r) => {
              if (r) {
                applySession(r.session);
                refreshGlobalTables("LIVE");
                if ((r.snap.grossPnlUsd ?? r.snap.pnlUsd) > 0) {
                  playSfx("win", sfxOn);
                  confetti({ particleCount: 90, spread: 80, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
                  toast.success(`${s.symbol} closed ${fmtPnl(r.snap.pnlUsd)} · verified on Hyperliquid`);
                }
              }
            })
            .finally(() => autoClosingIdsRef.current.delete(s.id));
        }
      }
      if (chains) setChainBalances(chains);
      if (lifetime) {
        setHlLifetime(lifetime);
        setHlFills(lifetime.rawFills);
      }
    },
    [applySession, refreshGlobalTables, sfxOn]
  );

  // Handle Privy wallet session sync (Phone Email/Google/Telegram + Embedded Wallet!)
  const handlePrivyWalletReady = useCallback(
    async (session: ConnectedWalletSession | null) => {
      if (!session) return;
      setWalletSession(session);
      setConnectModalOpen(false);
      await ensureWalletSession(session);
      refreshAccountAndChains(session.address);
    },
    [ensureWalletSession, refreshAccountAndChains]
  );

  // Boot: Telegram expand, EIP-6963 discovery, silent wallet session restore, & DB sync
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
            setMode(found.mode === "LIVE" ? "LIVE" : "PAPER");
            setTab("wins");
          }
        });
      }
    } catch {
      // ignore
    }

    const guestId = getOrCreateGuestId();
    restoreWalletSession().then(async (restored) => {
      // The stored token (if any) identifies the user; no wallet popup on page load.
      const synced = await syncDbSession({ guestId, referredBy: refCode });
      applySession(synced);
      if (restored) {
        setWalletSession(restored);
        refreshAccountAndChains(restored.address);
        if (!sessionIsWallet(synced, restored.address)) {
          toast("Sign in to sync your real trades", {
            description: "One free signature. It can't move funds.",
            action: { label: "Sign in", onClick: () => void ensureWalletSession(restored) },
            duration: 10_000,
          });
        }
      }
      refreshGlobalTables();
    });

    return () => stopDiscovery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applySession, refreshAccountAndChains, refreshGlobalTables]);

  // Listen for live account switches / disconnects on active EIP-1193 provider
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
        setLighterAccount(null);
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
      refreshAccountAndChains(nextAddr);
      void ensureWalletSession(nextSession);
      toast(`Switched wallet to ${shortAddr(nextAddr)}`);
    };

    const onDisconnect = () => {
      setWalletSession(null);
      setHlAccount(null);
      setLighterAccount(null);
      setChainBalances(null);
    };

    prov.on("accountsChanged", onAccountsChanged);
    prov.on("disconnect", onDisconnect);
    return () => {
      prov.removeListener?.("accountsChanged", onAccountsChanged);
      prov.removeListener?.("disconnect", onDisconnect);
    };
  }, [walletSession, applySession, refreshAccountAndChains, ensureWalletSession]);

  const pxDecimalsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of markets) map[m.symbol] = m.pxDecimals;
    return map;
  }, [markets]);

  // Real-time PAPER auto-ratchet / TP / SL check (called on every 2-second live price tick!)
  const tickPaperAgainstMids = useCallback(
    (latestMids: Record<string, number>) => {
      for (const pos of openSnapsRef.current) {
        if (pos.mode !== "PAPER" || pos.status !== "OPEN") continue;
        if (autoClosingIdsRef.current.has(pos.id)) continue;
        const px = latestMids[pos.symbol];
        if (!px) continue;
        const isLong = pos.side === "LONG";

        if (!pos.beLocked && ((isLong && px >= pos.beTriggerPx) || (!isLong && px <= pos.beTriggerPx))) {
          autoClosingIdsRef.current.add(pos.id);
          lockDbSnapBe(pos.id)
            .then((r) => {
              if (r) {
                applySession(r.session);
                // Practice events only speak up while you're in Practice (real desk stays quiet and separate).
                if (modeRef.current === "PAPER") {
                  playSfx("ratchet", sfxOn);
                  toast.success(`${pos.symbol} locked at breakeven 🔒`, { id: `be-${pos.id}`, description: "Can't lose now" });
                }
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
                refreshGlobalTables("PAPER");
                // On the real desk, practice closes are recorded silently (no tab jump, no confetti).
                if (modeRef.current !== "PAPER") return;
                const label = r.snap.reason === "TP_HIT" ? "hit its target" : r.snap.reason === "BE_RATCHET" ? "closed at breakeven" : r.snap.reason === "SL_HIT" ? "hit its stop" : "closed";
                if (r.snap.pnlUsd > 0) {
                  playSfx("win", sfxOn);
                  confetti({ particleCount: 90, spread: 80, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
                  toast.success(`${pos.symbol} ${label} · ${fmtPnl(r.snap.pnlUsd)} 🧸`, { description: lessonFor(r.snap) });
                  setSelectedReceiptId(r.snap.id);
                  setTab("wins");
                } else {
                  playSfx("loss", sfxOn);
                  toast(`${pos.symbol} ${label} · ${fmtPnl(r.snap.pnlUsd)}`, { description: lessonFor(r.snap) });
                }
              }
            })
            .finally(() => autoClosingIdsRef.current.delete(pos.id));
        }
      }
    },
    [applySession, refreshGlobalTables, sfxOn]
  );

  // Live 5-Pillar scanner (SWR <5ms server cache + localStorage warm cache!)
  const refreshWalls = useCallback(async () => {
    try {
      const snap = await fetchLiveWallSnapshots();
      setMarkets(snap.markets);
      if (snap.macro) setMacro(snap.macro);
      setMids((prev) => ({ ...prev, ...snap.mids }));
      marketsRef.current = snap.markets;
      midsRef.current = { ...midsRef.current, ...snap.mids };

      try {
        localStorage.setItem(
          "snapperp_walls_cache_v5",
          JSON.stringify({ markets: snap.markets, macro: snap.macro, mids: snap.mids })
        );
      } catch {
        // ignore quota
      }

      if (snap.markets.length > 0) {
        setSelectedSymbol((cur) =>
          snap.markets.some((m) => m.symbol === cur) ? cur : snap.markets[0].symbol
        );
      }

      tickPaperAgainstMids(midsRef.current);
    } catch {
      // keep previous snapshot
    } finally {
      setLoadingWalls(false);
    }
  }, [tickPaperAgainstMids]);

  useEffect(() => {
    refreshWalls();
    const id = window.setInterval(refreshWalls, 8000);
    return () => window.clearInterval(id);
  }, [refreshWalls]);

  // Fast 2-second real-time price feed across ALL 18 assets (Crypto + XAU + NVDA/TSLA!)
  useEffect(() => {
    const id = window.setInterval(async () => {
      const fast = await fetchFastHlMids();
      if (!fast) return;
      midsRef.current = { ...midsRef.current, ...fast };
      setMids((prev) => ({ ...prev, ...fast }));
      tickPaperAgainstMids(midsRef.current);
    }, 2000);
    return () => window.clearInterval(id);
  }, [tickPaperAgainstMids]);

  useEffect(() => {
    const id = window.setInterval(() => refreshGlobalTables(mode), 20_000);
    return () => window.clearInterval(id);
  }, [mode, refreshGlobalTables]);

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
    await ensureWalletSession(session);
    toast.success(`${session.walletName} connected · ${shortAddr(session.address)}`);
    await Promise.all([refreshAccountAndChains(session.address), refreshGlobalTables(mode)]);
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
    if (privyControls?.authenticated) {
      await privyControls.logout().catch(() => {});
    }
    setWalletSession(null);
    setHlAccount(null);
    setLighterAccount(null);
    setChainBalances(null);
    setHlFills([]);
    clearSessionToken();
    const synced = await syncDbSession({ guestId: getOrCreateGuestId() });
    applySession(synced);
    toast("Disconnected cleanly.");
  }

  async function handleSaveHandle(newHandle: string) {
    if (!dbUser) return;
    try {
      const updated = await updateDbHandle(dbUser.id, newHandle);
      applySession(updated);
      refreshGlobalTables(mode);
      toast.success(`You're ${updated.user.handle} now`);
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
      const res = await enableOneTapTrading(
        walletSession?.provider ?? null,
        walletClient,
        walletAddress,
        needsBuilder
      );
      playSfx("win", sfxOn);
      confetti({ particleCount: 65, spread: 70, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
      toast.success(
        res.builderApproved
          ? "Hyperliquid 1-Tap armed & saved across reloads!"
          : "1-Tap Agent armed! Ready for zero-popup scalps."
      );
      await refreshAccountAndChains(walletAddress);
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
      await transferSpotToPerp(walletSession?.provider ?? null, walletClient, amountUsd);
      playSfx("win", sfxOn);
      toast.success(`Moved $${amountUsd.toFixed(2)} to perps`);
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
      await bindSnapPerpReferrer(walletSession?.provider ?? null, walletClient, code);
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
      await withdrawUsdcFromHyperliquid(walletSession?.provider ?? null, walletClient, walletAddress, amountUsd);
      playSfx("pop", sfxOn);
      toast.success(`Withdrawing $${amountUsd.toFixed(2)} to Arbitrum`);
      setTimeout(() => refreshAccountAndChains(walletAddress), 3500);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Withdrawal failed");
    } finally {
      setBusyAction(null);
    }
  }

  // Execute scalp (Practice OR Real Lighter 0%-Fee OR Real Hyperliquid L1!)
  async function handleSnap(plan: ComputedScalpPlan, opts: { skipTilt?: boolean } = {}) {
    if (busySnap) return;
    // Anti-tilt: 2 losses inside 30 min → suggest a 10-minute breather (user can override once).
    const pauseUntil = tiltPauseUntil(closedSnaps);
    if (!opts.skipTilt && pauseUntil && Date.now() > tiltOverrideUntilRef.current) {
      setTiltPause({ until: pauseUntil, plan });
      return;
    }
    setBusySnap(true);
    try {
      let activeUser = dbUser;
      if (!activeUser) {
        const s = await syncDbSession({ guestId: getOrCreateGuestId() });
        applySession(s);
        activeUser = s?.user || null;
      }

      if (mode === "PAPER") {
        const paperOpens = openSnaps.filter((s) => s.mode === "PAPER");
        if (paperOpens.length >= 3) {
          toast("Ted guards 3 practice trades at a time. Close one first.");
          setTab("live");
          return;
        }
        if (activeUser) {
          const res = await createDbSnap(activeUser.id, {
            symbol: plan.market.symbol,
            side: plan.market.side,
            mode: "PAPER",
            venue: "paper",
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
        setSnapMoment({ symbol: plan.market.symbol, side: plan.market.side, real: false });
        refreshGlobalTables("PAPER");
        setTab("live");
        return;
      }

      // REAL MONEY MODE — STRICTLY SEPARATED FROM PRACTICE!
      if (!walletAddress || !walletSession) {
        toast("Log in or connect a wallet to trade real USDC");
        setConnectModalOpen(true);
        return;
      }
      // Real trades are only placed once the session is provably this wallet's, so every fill gets recorded.
      if (!(await ensureWalletSession(walletSession))) return;
      activeUser = sessionRef.current?.user || activeUser;

      if (liveVenue === "lighter") {
        if (!lighterCreds) {
          toast("Add a trading-only Lighter key in Funds and Keys first");
          setTab("wallet");
          return;
        }
        const ltFill = await executeRealLighterScalp(lighterCreds, plan);
        if (activeUser) {
          const actualNotional = Number((ltFill.filledSz * ltFill.avgPx).toFixed(2));
          const res = await createDbSnap(activeUser.id, {
            symbol: plan.market.symbol,
            side: plan.market.side,
            mode: "LIVE",
            venue: "lighter",
            size: ltFill.filledSz,
            notionalUsd: actualNotional || plan.notionalUsd,
            entryPx: ltFill.avgPx,
            slPx: plan.slPx,
            tpPx: plan.tpPx,
            beTriggerPx: plan.beTriggerPx,
            riskUsd: plan.riskUsd,
            vibeTag: plan.market.vibeTag,
            txHash: ltFill.entryTx.slice(0, 100),
          });
          if (res) applySession(res.session);
        }
        playSfx("snap", sfxOn);
        confetti({ particleCount: 90, spread: 80, origin: { y: 0.75 }, colors: CONFETTI_COLORS });
        setSnapMoment({ symbol: plan.market.symbol, side: plan.market.side, real: true });
        toast.success(`${plan.market.symbol} ${plan.market.side.toLowerCase()} filled at $${ltFill.avgPx} · Lighter, 0% fee`);
        await Promise.all([refreshAccountAndChains(walletAddress), refreshGlobalTables("LIVE")]);
        setTab("live");
      } else {
        if (plan.market.hlAssetIndex < 0) {
          toast(`${plan.market.symbol} isn't on Hyperliquid. Switch to Lighter.`);
          return;
        }
        if (!walletClient) {
          setConnectModalOpen(true);
          return;
        }
        if ((hlAccount?.accountValue ?? 0) < 1.5) {
          toast("Add funds to Hyperliquid first");
          setTab("wallet");
          return;
        }
        if (!hlAccount?.oneTapEnabled) {
          toast("Turn on one-tap trading for Hyperliquid first");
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
            venue: "hyperliquid",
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
        setSnapMoment({ symbol: plan.market.symbol, side: plan.market.side, real: true });
        toast.success(`${plan.market.symbol} ${plan.market.side.toLowerCase()} filled at $${fillRes.avgPx} · Hyperliquid`);
        await Promise.all([refreshAccountAndChains(walletAddress), refreshGlobalTables("LIVE")]);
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
    if (!r) {
      toast.error("Couldn't close right now. Your position is unchanged, tap again in a few seconds.");
      return;
    }
    if (r) {
      applySession(r.session);
      refreshGlobalTables("PAPER");
      if (r.snap.pnlUsd > 0) {
        playSfx("win", sfxOn);
        confetti({ particleCount: 95, spread: 82, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
        toast.success(`Banked ${fmtPnl(r.snap.pnlUsd)} in practice 🧸`, { description: lessonFor(r.snap) });
        setSharedSnap(null);
        setSelectedReceiptId(r.snap.id);
        setTab("wins");
      } else {
        playSfx("loss", sfxOn);
        toast(`Practice closed ${fmtPnl(r.snap.pnlUsd)}`, { description: lessonFor(r.snap) });
      }
    }
  }

  async function handleLockRealBe(pos: LiveHlPosition) {
    if (!walletClient || !walletAddress) return;
    setBusyAction(`be-${pos.coin}`);
    try {
      await ratchetRealStopToBreakeven(walletClient, walletAddress, pos, pxDecimalsMap[pos.coin] ?? 2);
      playSfx("ratchet", sfxOn);
      toast.success(`${pos.coin} HL stop ratcheted to Breakeven+ 🔒`);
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
      const matching = openSnaps.find(
        (s) => s.mode === "LIVE" && s.venue !== "lighter" && s.symbol === pos.coin
      );
      const settle = await fetchRealTradeSettlement(
        walletAddress,
        pos.coin,
        matching?.openedAt || Date.now() - 300_000,
        pos.entryPx,
        avgExitPx
      );
      if (matching) {
        // The server re-reads your fills from Hyperliquid; the numbers on the receipt are its own.
        const closed = await closeDbSnap(matching.id, settle.exitPx, "MANUAL");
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
        `Closed HL ${pos.coin} @ $${settle.exitPx} · ${fmtPnl(settle.grossPnlUsd)} gross (${fmtPnl(settle.netPnlUsd)} net)`
      );
      await Promise.all([refreshAccountAndChains(walletAddress), refreshGlobalTables("LIVE")]);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Close failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLockLighterBe(pos: LiveLighterPosition) {
    if (!lighterCreds || !walletAddress) {
      toast("Add your Lighter key in Funds and Keys first");
      setTab("wallet");
      return;
    }
    setBusyAction(`lt-be-${pos.symbol}`);
    try {
      const matching = openSnaps.find(
        (s) => s.mode === "LIVE" && s.venue === "lighter" && s.symbol === pos.symbol
      );
      const tpPx =
        matching?.tpPx || (pos.side === "LONG" ? pos.avgEntry * 1.016 : pos.avgEntry * 0.984);
      const res = await ratchetRealLighterBe(lighterCreds, pos, tpPx);
      if (matching) {
        const updated = await lockDbSnapBe(matching.id, res.newSlPx);
        if (updated) applySession(updated.session);
      }
      playSfx("ratchet", sfxOn);
      toast.success(`Lighter ${pos.symbol} OCO ratcheted to BE+ ($${res.newSlPx}) 🔒`);
      await refreshAccountAndChains(walletAddress);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Lighter BE+ ratchet failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCloseLighter(pos: LiveLighterPosition) {
    if (!lighterCreds || !walletAddress) {
      toast("Add your Lighter key in Funds and Keys first");
      setTab("wallet");
      return;
    }
    setBusyAction(`lt-close-${pos.symbol}`);
    try {
      const { exitPx } = await closeRealLighterPosition(lighterCreds, pos);
      const pnlUsd = Number(
        ((pos.side === "LONG" ? exitPx - pos.avgEntry : pos.avgEntry - exitPx) * pos.size).toFixed(4)
      );
      const matching = openSnaps.find(
        (s) => s.mode === "LIVE" && s.venue === "lighter" && s.symbol === pos.symbol
      );
      if (matching) {
        // Server settles from Lighter's realized PnL for this market (verified), never from these numbers.
        const closed = await closeDbSnap(matching.id, exitPx, "MANUAL");
        if (closed) {
          applySession(closed.session);
          setSharedSnap(null);
          setSelectedReceiptId(closed.snap.id);
        }
      }
      playSfx(pnlUsd > 0 ? "win" : "loss", sfxOn);
      if (pnlUsd > 0) {
        confetti({ particleCount: 95, spread: 82, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
        setTab("wins");
      }
      toast.success(`Closed Lighter ${pos.symbol} (0% Fee!) @ $${exitPx.toFixed(2)} · ${fmtPnl(pnlUsd)}`);
      await Promise.all([refreshAccountAndChains(walletAddress), refreshGlobalTables("LIVE")]);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Lighter close failed");
    } finally {
      setBusyAction(null);
    }
  }

  const paperOpens = openSnaps.filter((s) => s.mode === "PAPER");
  const liveLtOpens = (lighterAccount?.positions || []).filter((p) => p.size > 0);
  const liveCount =
    mode === "PAPER" ? paperOpens.length : (hlAccount?.positions.length || 0) + liveLtOpens.length;
  const winsCount = closedSnaps.filter((t) => t.mode === mode && t.pnlUsd > 0).length;

  const activeVenueFreeUsd =
    liveVenue === "lighter"
      ? lighterAccount?.available ?? chainBalances?.lighterAvailable ?? 0
      : hlAccount?.accountValue ?? 0;

  const totalRealEquityUsd =
    (hlAccount?.accountValue ?? 0) +
    (lighterAccount?.collateral ?? chainBalances?.lighterCollateral ?? 0);

  const activeMarket = useMemo(() => {
    const found = markets.find((m) => m.symbol === selectedSymbol) || markets[0] || null;
    if (!found) return null;
    const livePx = mids[found.symbol] || found.livePx;
    return { ...found, livePx };
  }, [markets, selectedSymbol, mids]);

  const activeChartPlan = useMemo(() => {
    if (!activeMarket) return null;
    const maxCap =
      mode === "LIVE" && activeVenueFreeUsd > 0
        ? Math.max(12, activeVenueFreeUsd * Math.min(activeMarket.maxLeverage || 10, 8) * 0.85)
        : undefined;
    return buildScalpPlan(activeMarket, riskUsd, maxCap);
  }, [activeMarket, riskUsd, mode, activeVenueFreeUsd]);

  const headerMood: TeddyMood =
    liveCount > 0
      ? "guard"
      : (dbUser?.streak ?? 0) >= 2
        ? "hype"
        : dbUser?.antiTilt
          ? "sad"
          : "idle";

  const isMobileWinsDark = tab === "wins";
  const isLiveMode = mode === "LIVE";

  // Practice → real money: 3 practice wins first. Anyone who already trades real money (history or funds) skips it.
  const practiceWinCount = practiceWins(closedSnaps);
  const liveUnlocked =
    practiceWinCount >= PRACTICE_WINS_TO_UNLOCK ||
    closedSnaps.some((s) => s.mode === "LIVE") ||
    openSnaps.some((s) => s.mode === "LIVE") ||
    totalRealEquityUsd > 0.5;
  const gatedSetMode = (m: "PAPER" | "LIVE") => {
    if (m === "LIVE" && !liveUnlocked) {
      const left = PRACTICE_WINS_TO_UNLOCK - practiceWinCount;
      toast(`Win ${left} more practice snap${left === 1 ? "" : "s"} to unlock real USDC 🔒`, {
        description: "Ted wants to see your plan work with play money first.",
      });
      setMode("PAPER");
      return;
    }
    setMode(m);
  };
  const closeSnapMoment = useCallback(() => setSnapMoment(null), []);
  const tedOutfit = outfitForLevel(getLevelInfo(dbUser?.xp ?? 0).level);
  const tedNow = tedLine({
    markets,
    openSnaps: openSnaps.filter((s) => s.mode === mode),
    mids,
    tiltUntil: tiltPauseUntil(closedSnaps),
    handle: dbUser?.handle,
  });
  const myLastWin = closedSnaps.find((s) => s.mode === mode && s.pnlUsd > 0) ?? null;

  return (
    <div
      className={`min-h-full w-full overflow-x-clip transition-colors duration-200 ${
        isMobileWinsDark
          ? "bg-night lg:bg-transparent"
          : isLiveMode
            ? "live-desk-bg"
            : "practice-arena-bg"
      }`}
    >
      {HAS_PRIVY && (
        <PrivySyncBridge
          onControls={setPrivyControls}
          onPrivyWalletReady={handlePrivyWalletReady}
        />
      )}

      {/* UNMISTAKABLE TOP MODE ISOLATION RIBBON (1-line crisp on phones & desktop!) */}
      <div
        className={`w-full border-b-[2.5px] border-ink px-3 py-1.5 text-[11px] sm:text-[11.5px] font-black flex items-center justify-between sm:justify-center gap-2 ${
          isLiveMode ? "bg-night text-white" : "bg-lemon text-ink"
        }`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          {isLiveMode ? (
            <>
              <span className="w-2 h-2 rounded-full bg-long animate-pulse shrink-0" />
              <span className="truncate">
                REAL DESK · ${totalRealEquityUsd.toFixed(2)}
                <span className="hidden sm:inline"> (0% Fee Lighter + HL)</span>
              </span>
            </>
          ) : (
            <span className="truncate">
              🎮 PRACTICE · ${(dbUser?.paperCash ?? 1000).toFixed(0)} PLAY
              <span className="hidden sm:inline"> MONEY · ZERO RISK</span>
            </span>
          )}
        </span>
        <button
          onClick={() => gatedSetMode(isLiveMode ? "PAPER" : "LIVE")}
          className={`shrink-0 px-2.5 py-0.5 rounded-full border-2 border-ink text-[10.5px] font-black press ${
            isLiveMode ? "bg-lemon text-ink" : "bg-night text-long"
          }`}
        >
          {isLiveMode ? "Practice" : liveUnlocked ? "Real USDC →" : `Real USDC 🔒 ${Math.min(practiceWinCount, PRACTICE_WINS_TO_UNLOCK)}/${PRACTICE_WINS_TO_UNLOCK}`}
        </button>
      </div>

      <div className="mx-auto w-full max-w-[440px] lg:max-w-[1220px] min-h-full relative overflow-x-clip lg:px-6 lg:pb-10">
        {/* Global Header */}
        <header
          className={`px-4 sm:px-5 lg:px-0 pt-3.5 pb-2 ${
            isMobileWinsDark ? "hidden lg:block" : "block"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <TalkingTed mood={headerMood} outfit={tedOutfit} onClick={() => setTab("cards")} />
              <div>
                <div className="font-display font-bold text-[22px] leading-none tracking-tight flex items-center gap-2">
                  SnapPerp
                  <span
                    className={`hidden sm:inline-block text-[10px] font-black px-2 py-0.5 rounded-full border-2 border-ink ${
                      isLiveMode ? "bg-long text-ink" : "bg-lilac text-ink"
                    }`}
                  >
                    {isLiveMode ? "REAL DESK" : "PRACTICE"}
                  </span>
                </div>
                <div className="text-[11.5px] text-muted font-extrabold mt-0.5 whitespace-nowrap truncate max-w-[150px] sm:max-w-none">
                  {isLiveMode
                    ? `${dbUser?.handle || "Trader"} · LT $${(lighterAccount?.collateral ?? 0).toFixed(2)} · HL $${(hlAccount?.accountValue ?? 0).toFixed(2)}`
                    : `$${(dbUser?.paperCash ?? 1000).toFixed(0)} play · ${dbUser?.handle || "Cub"}`}
                </div>
              </div>
            </div>

            {/* Desktop Center Nav Pills */}
            <div className="hidden lg:flex items-center gap-1.5 bg-card p-1.5 rounded-full border-[2.5px] border-ink shadow-[4px_4px_0_rgb(var(--c-shadow))]">
              {[
                { id: "cards" as const, label: isLiveMode ? "Trade" : "Practice" },
                { id: "live" as const, label: liveCount > 0 ? `Guard (${liveCount})` : "Guard" },
                { id: "wins" as const, label: "Receipts" },
                { id: "wallet" as const, label: "Den" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-4 py-1.5 rounded-full font-display font-bold text-sm transition-colors ${
                    tab === t.id
                      ? isLiveMode
                        ? "bg-long text-ink border-2 border-ink"
                        : "bg-lemon text-ink border-2 border-ink"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <button
                onClick={() => setSfxOn((s) => !s)}
                title={sfxOn ? "Mute sounds" : "Enable sounds"}
                className="w-9 h-9 rounded-full bg-card sticker-sm press flex items-center justify-center"
              >
                {sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-muted" />}
              </button>
              <StreakPill streak={liveDayStreak(dbUser)} />
            </div>
          </div>

          {/* Mobile / Quick Status Chips */}
          <div className="flex items-center gap-1.5 pt-2.5 overflow-x-auto no-scrollbar">
            {walletAddress ? (
              <button onClick={() => setTab("wallet")} className="chip bg-card font-mono text-[11px] press">
                {walletSession?.walletName ? `${walletSession.walletName} · ` : ""}
                {shortAddr(walletAddress)}
              </button>
            ) : (
              <button
                onClick={() => setConnectModalOpen(true)}
                disabled={busyAction === "connect"}
                className="chip bg-lemon press"
              >
                ⚡ 1-Tap Login
              </button>
            )}

            {isLiveMode && (
              <div className="inline-flex items-center gap-1 bg-card p-0.5 rounded-full border-2 border-ink shrink-0">
                <button
                  onClick={() => {
                    userPickedVenueRef.current = true;
                    setLiveVenue("hyperliquid");
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition-colors ${
                    liveVenue === "hyperliquid" ? "bg-aqua text-ink border border-ink" : "text-muted"
                  }`}
                >
                  💧 HL ${(hlAccount?.accountValue ?? 0).toFixed(2)}
                </button>
                <button
                  onClick={() => {
                    userPickedVenueRef.current = true;
                    setLiveVenue("lighter");
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition-colors ${
                    liveVenue === "lighter" ? "bg-long-tint text-long-ink border border-ink" : "text-muted"
                  }`}
                >
                  ⚡ Lighter 0% · ${(lighterAccount?.collateral ?? 0).toFixed(2)}
                </button>
              </div>
            )}

            <LevelChip xp={dbUser?.xp ?? 0} onClick={() => setTab("wallet")} />
          </div>
        </header>

        {tab === "cards" && (
          <div className="px-4 sm:px-5 lg:px-0 pt-0.5 pb-1 lg:max-w-[420px] flex flex-col gap-2">
            <TealHero
              pose={tedNow.pose}
              text={tedNow.text}
              outfit={tedOutfit}
              winsToday={countWinsToday(closedSnaps.filter((s) => s.mode === mode))}
              goal={3}
              onJar={() => setTab("wallet")}
            />
            <FreshSnaps
              snaps={recentGlobalSnaps}
              me={dbUser?.handle}
              myLast={myLastWin}
              onOpen={(s) => {
                setSharedSnap(s);
                setTab("wins");
              }}
              onOpenMine={() => {
                if (myLastWin) {
                  setSharedSnap(null);
                  setSelectedReceiptId(myLastWin.id);
                  setTab("wins");
                } else {
                  document.getElementById("snap-deck")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }
              }}
            />
          </div>
        )}

        {/* Responsive 2-Column Desktop Studio / Single-Column Mobile App */}
        <main className="lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:gap-6 lg:items-start lg:pt-2">
          <section className="min-w-0">
            {(tab === "cards" || tab === "tables") && (
              <>
                <div className={tab === "tables" ? "hidden lg:block" : "block"}>
                  {/* ALWAYS-VISIBLE MOBILE TRADINGVIEW CHART right above the Swipe Card (zero drag conflict!) */}
                  {activeMarket && activeChartPlan && (
                    <div className="lg:hidden px-4 sm:px-5 pt-1.5">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-black text-muted">
                          Live chart · {activeMarket.symbol}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowMobileChart((v) => !v)}
                          className="text-[10.5px] font-black underline text-ink"
                        >
                          {showMobileChart ? "Collapse chart" : "Show chart"}
                        </button>
                      </div>
                      {showMobileChart && (
                        <CandleChart
                          symbol={activeMarket.symbol}
                          pxDecimals={activeMarket.pxDecimals}
                          livePx={activeMarket.livePx}
                          entryPx={activeChartPlan.entryPx}
                          slPx={activeChartPlan.slPx}
                          tpPx={activeChartPlan.tpPx}
                          side={activeMarket.side}
                          compact
                        />
                      )}
                    </div>
                  )}

                  <div id="snap-deck" className="scroll-mt-4" />
                  <SwipeCardDeck
                    markets={markets}
                    selectedSymbol={selectedSymbol}
                    onSelectSymbol={setSelectedSymbol}
                    mids={mids}
                    loading={loadingWalls}
                    mode={mode}
                    liveVenue={liveVenue}
                    onChangeLiveVenue={(v) => {
                      userPickedVenueRef.current = true;
                      setLiveVenue(v);
                    }}
                    lighterAvailable={lighterAccount?.available ?? chainBalances?.lighterAvailable ?? 0}
                    hlAvailable={hlAccount?.withdrawable ?? 0}
                    liveAccountValue={activeVenueFreeUsd}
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
                      mode={mode}
                      macro={macro}
                      markets={markets}
                      selectedSymbol={selectedSymbol}
                      myOpenSnaps={openSnaps}
                      myClosedSnaps={closedSnaps}
                      hlFills={hlFills}
                      hlLifetime={hlLifetime}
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
                        refreshGlobalTables(mode);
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
                lighterAccount={lighterAccount}
                mids={mids}
                pxDecimalsMap={pxDecimalsMap}
                busyAction={busyAction}
                onLockPaperBe={handleLockPaperBe}
                onClosePaper={handleClosePaper}
                onLockRealBe={handleLockRealBe}
                onCloseReal={handleCloseReal}
                onLockLighterBe={handleLockLighterBe}
                onCloseLighter={handleCloseLighter}
                onFindWall={() => setTab("cards")}
                onOpenWins={() => setTab("wins")}
              />
            )}

            {tab === "wins" && (
              <WinsStudioView
                mode={mode}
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
              <div className="px-4 sm:px-5 lg:px-0 pt-1 pb-3">
                <HoneyPots
                  user={dbUser}
                  closed={closedSnaps}
                  outfit={tedOutfit}
                  hlUsd={hlAccount?.accountValue ?? 0}
                  lighterUsd={lighterAccount?.collateral ?? chainBalances?.lighterCollateral ?? 0}
                  walletUsd={(chainBalances?.baseUsdc ?? 0) + (chainBalances?.arbUsdc ?? 0)}
                  connected={Boolean(walletAddress)}
                  mode={mode}
                  onConnect={() => setConnectModalOpen(true)}
                  onFund={() => {
                    if (mode !== "LIVE") gatedSetMode("LIVE");
                    window.setTimeout(() => document.getElementById("funds")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                  }}
                  onPractice={() => setTab("cards")}
                />
                <div id="funds" className="scroll-mt-4" />
              </div>
            )}
            {tab === "wallet" && (
              <WalletPlayView
                mode={mode}
                setMode={gatedSetMode}
                user={dbUser}
                openPaperSnaps={paperOpens}
                mids={mids}
                closedSnaps={closedSnaps}
                walletAddress={walletAddress}
                walletName={walletSession?.walletName ?? null}
                hlAccount={hlAccount}
                lighterAccount={lighterAccount}
                lighterCreds={lighterCreds}
                chainBalances={chainBalances}
                busyAction={busyAction}
                onSaveHandle={handleSaveHandle}
                onOpenConnectModal={() => setConnectModalOpen(true)}
                onDisconnectWallet={handleDisconnectWallet}
                onSaveLighterCreds={(creds) => {
                  if (!walletAddress) return;
                  saveLighterCreds(walletAddress, creds);
                  setLighterCreds(loadLighterCreds(walletAddress));
                  setLiveVenue("lighter");
                  playSfx("win", sfxOn);
                  toast.success(`Lighter key #${creds.apiKeyIndex} saved in this browser`);
                }}
                onClearLighterCreds={() => {
                  clearLighterCreds(walletAddress);
                  setLighterCreds(null);
                  toast("Lighter browser key removed.");
                }}
                onEnableOneTap={handleEnableOneTap}
                onTransferSpotToPerp={handleTransferSpotToPerp}
                onBindReferral={handleBindReferral}
                onDepositRelay={handleDepositRelay}
                onDepositHlArb={handleDepositHlArb}
                onWithdrawHl={handleWithdrawHl}
                onRefreshBalances={async () => {
                  if (walletAddress) {
                    await refreshAccountAndChains(walletAddress);
                    toast.success("Balances updated");
                  }
                }}
                onResetPaper={async () => {
                  if (dbUser) {
                    const s = await resetDbPaper(dbUser.id);
                    applySession(s);
                    playSfx("pop", sfxOn);
                    toast("Play balance reset to $1,000");
                  }
                }}
                onGoCards={() => setTab("cards")}
                liveUnlocked={liveUnlocked}
              />
            )}
            {tab === "wallet" && (
              <div className="px-4 sm:px-5 lg:px-0 pt-3 pb-28 lg:pb-0 flex flex-col gap-3.5">
                {mode === "PAPER" && <LeagueCard refreshKey={closedSnaps.length} />}
                <StickerBook
                  closed={closedSnaps}
                  xp={dbUser?.xp ?? 0}
                  userId={dbUser?.id}
                  bestStreak={dbUser?.bestStreak ?? 0}
                  totalClosed={(dbUser?.winsCount ?? 0) + (dbUser?.lossesCount ?? 0)}
                  totalWins={dbUser?.winsCount ?? 0}
                />
              </div>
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
              mode={mode}
              macro={macro}
              markets={markets}
              selectedSymbol={selectedSymbol}
              myOpenSnaps={openSnaps}
              myClosedSnaps={closedSnaps}
              hlFills={hlFills}
              hlLifetime={hlLifetime}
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
                refreshGlobalTables(mode);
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
          privyAvailable={HAS_PRIVY}
          privyReady={Boolean(privyControls?.ready)}
          busy={busyAction === "connect"}
          onPrivyLogin={() => {
            if (!privyControls?.ready) {
              toast("Login is still loading. Try again in a second.");
              return;
            }
            setConnectModalOpen(false);
            try {
              privyControls.login();
            } catch (e: unknown) {
              toast.error((e as Error)?.message || "Privy login failed — verify snapperp.tech is whitelisted in Privy Dashboard.");
            }
          }}
          onSelectInjected={handleSelectInjected}
          onSelectWalletConnect={handleSelectWalletConnect}
        />

        <XpWatcher xp={dbUser?.xp} />
        <SnapMoment moment={snapMoment} onDone={closeSnapMoment} />
        {showOnboarding && <Onboarding onDone={() => setShowOnboarding(false)} />}
        {tiltPause && (
          <TiltPause
            until={tiltPause.until}
            onBreak={() => setTiltPause(null)}
            onOverride={() => {
              const p = tiltPause.plan;
              tiltOverrideUntilRef.current = tiltPause.until;
              setTiltPause(null);
              void handleSnap(p, { skipTilt: true });
            }}
          />
        )}

        {/* Ted's pill: a Dynamic-Island style note pinned above the content. One at a time,
            short-lived, swipe to dismiss, and it sits under full-screen moments (welcome, breather,
            snap moment) so nothing ever lands in the middle of the screen. */}
        <Toaster
          position={IS_DESKTOP ? "top-right" : "top-center"}
          offset={{ top: 16, right: 16 }}
          mobileOffset={{ top: 8, left: 12, right: 12 }}
          visibleToasts={1}
          duration={2600}
          gap={6}
          style={{ zIndex: 45 }}
          icons={{
            success: <Pip size={20} />,
            info: <Pip size={20} />,
            warning: <span aria-hidden>🍯</span>,
            error: <span aria-hidden>🧸</span>,
          }}
          toastOptions={{
            unstyled: true,
            classNames: {
              toast: "ted-pill",
              title: "ted-pill-title",
              description: "ted-pill-desc",
              icon: "ted-pill-icon",
              error: "ted-pill-error",
            },
          }}
        />
      </div>
    </div>
  );
}

export default App;
