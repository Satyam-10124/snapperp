import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Toaster, toast } from "sonner";
import { Volume2, VolumeX, Moon, Sun, KeyRound, Gift, Lock } from "lucide-react";
import type { Address } from "viem";
import { applyTheme, initialTheme, type Theme } from "./lib/theme";
import {
  buildAssetPlaybookVariants,
  buildScalpPlan,
  fetchLiveWallSnapshots,
  type ComputedScalpPlan,
  type MacroRegimeSnapshot,
  type MarketWallSnapshot,
  type PlaybookVariantId,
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
  activateLighterOneTapSession,
  clearLighterCreds,
  closeRealLighterPosition,
  executeRealLighterScalp,
  fetchLiveLighterAccount,
  isInvalidLighterKeyError,
  loadLighterCreds,
  pickDeviceLighterKeyIndex,
  ratchetRealLighterBe,
  saveLighterCreds,
  type LighterCredentials,
  type LiveLighterAccountState,
  type LiveLighterPosition,
} from "./lib/lighter";
import { startHyperliquidLiveStream } from "./lib/live-ws";
import { startLighterLiveStream, type LighterMarkTick } from "./lib/lighter-ws";
import {
  buildWalletClient,
  checkPrivyOriginAllowed,
  connectInjectedWallet,
  connectWalletConnect,
  disconnectWalletSession,
  getDiscoveredWallets,
  initWalletDiscovery,
  resetWalletCache,
  restoreWalletSession,
  resumeWalletConnectRelay,
  type ConnectedWalletSession,
  type DiscoveredWallet,
} from "./lib/wallet";
import {
  depositUsdcToHyperliquid,
  depositUsdcToLighterViaRelay,
  fetchUserChainBalances,
  withdrawUsdcFromHlViaRelay,
  withdrawUsdcFromLighterViaRelay,
  type UserChainBalances,
} from "./lib/funds";
import { initAudioUnlock, playSfx } from "./lib/sfx";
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
import KingBonusView from "./components/KingBonusView";
import { FreshSnaps, SnapMoment, TealHero, buildTedHeroStatus } from "./components/TedWorld";
import Onboarding, { needsOnboarding } from "./components/Onboarding";
import {
  closeKingSponsoredPosition,
  executeKingSponsoredScalp,
  fetchKingSponsoredAccount,
  loadSavedKingSession,
  ratchetKingSponsoredBe,
  saveKingSession,
  type ActiveKingSession,
} from "./lib/king-bonus";

const CONFETTI_COLORS = ["#3DDC97", "#FFE45C", "#97FCE4", "#FF7A7A", "#E4DBFF"];
const PRIVY_APP_ID = (import.meta.env.VITE_PRIVY_APP_ID as string | undefined) || "";
const HAS_PRIVY = Boolean(PRIVY_APP_ID);

export function App() {
  const initialRoute = useMemo<"king" | "bonus" | null>(() => {
    if (typeof window === "undefined") return null;
    const p = window.location.pathname.toLowerCase().replace(/\/+$/, "");
    if (p === "/king") return "king";
    if (p === "/bonus") return "bonus";
    return null;
  }, []);

  const [tab, setTab] = useState<AppTab>(() => (initialRoute ? "access" : "cards"));
  const [accessSection, setAccessSection] = useState<"king" | "bonus">(
    () => initialRoute || "king"
  );
  const [kingSession, setKingSession] = useState<ActiveKingSession | null>(() =>
    loadSavedKingSession()
  );
  const [kingAccount, setKingAccount] = useState<LiveLighterAccountState | null>(null);
  const [privyOriginAllowed, setPrivyOriginAllowed] = useState(false);
  const [wcUri, setWcUri] = useState<string | null>(null);

  useEffect(() => {
    if (!PRIVY_APP_ID) return;
    let alive = true;
    checkPrivyOriginAllowed(PRIVY_APP_ID).then((ok) => {
      if (alive) setPrivyOriginAllowed(ok);
    });
    return () => {
      alive = false;
    };
  }, []);
  const isSponsored = Boolean(kingSession);

  const [mode, setMode] = useState<"PAPER" | "LIVE">(() => {
    if (loadSavedKingSession()) return "LIVE";
    try {
      return localStorage.getItem("snapperp_mode_v1") === "LIVE" ? "LIVE" : "PAPER";
    } catch {
      return "PAPER";
    }
  });
  const [liveVenue, setLiveVenue] = useState<"lighter" | "hyperliquid">(() => {
    try {
      return localStorage.getItem("snapperp_live_venue_v1") === "hyperliquid"
        ? "hyperliquid"
        : "lighter";
    } catch {
      return "lighter";
    }
  });
  const [riskUsd, setRiskUsd] = useState<number>(5);
  const [targetR, setTargetR] = useState<number>(2.25);
  const [variantId, setVariantId] = useState<PlaybookVariantId>("flagship");
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [lighterWsLive, setLighterWsLive] = useState<boolean>(false);
  const [lighterMarks, setLighterMarks] = useState<Record<string, LighterMarkTick>>({});
  const [snapMoment, setSnapMoment] = useState<{ symbol: string; side: "LONG" | "SHORT"; real: boolean } | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !initialRoute && needsOnboarding());
  const [sharedCopyNote, setSharedCopyNote] = useState<string | null>(null);
  const [autoBeEnabled, setAutoBeEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("snapperp_auto_be_v1");
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const autoBeFiredRef = useRef<Set<string>>(new Set());
  const [sfxOn, setSfxOn] = useState<boolean>(true);
  const [theme, setTheme] = useState<Theme>(() => initialTheme());
  useEffect(() => {
    applyTheme(theme, false);
  }, [theme]);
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
  const [showMobileChart, setShowMobileChart] = useState<boolean>(true);

  // SQLite DB-backed User Profile & Snaps
  const [dbUser, setDbUser] = useState<DbUserProfile | null>(null);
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

  const refreshKingAccount = useCallback(async (sessionToken: string) => {
    try {
      const res = await fetchKingSponsoredAccount(sessionToken);
      if (!res) {
        saveKingSession(null);
        setKingSession(null);
        setKingAccount(null);
        toast("Sponsored team session expired or was revoked.");
        return;
      }
      setKingAccount(res.account);
    } catch {
      // transient network hiccup
    }
  }, []);

  useEffect(() => {
    if (!kingSession?.sessionToken) {
      setKingAccount(null);
      return;
    }
    setMode("LIVE");
    setLiveVenue("lighter");
    void refreshKingAccount(kingSession.sessionToken);
    const id = window.setInterval(() => void refreshKingAccount(kingSession.sessionToken), 8000);
    return () => window.clearInterval(id);
  }, [kingSession?.sessionToken, refreshKingAccount]);

  const openAccessView = useCallback((sec: "king" | "bonus") => {
    setAccessSection(sec);
    setTab("access");
    window.history.replaceState({}, "", sec === "king" ? "/king" : "/bonus");
  }, []);

  const applySession = useCallback((sess: SessionPayload | null) => {
    if (!sess) return;
    setDbUser(sess.user);
    setOpenSnaps(sess.openSnaps);
    setClosedSnaps(sess.closedSnaps);
    openSnapsRef.current = sess.openSnaps;
  }, []);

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
      if (lt) {
        setLighterAccount(lt);
        if (lt.found) {
          const activeLtSyms = new Set(lt.positions.filter((p) => p.size > 0).map((p) => p.symbol));
          for (const s of openSnapsRef.current) {
            if (s.mode !== "LIVE" || s.venue !== "lighter" || s.status !== "OPEN") continue;
            if (activeLtSyms.has(s.symbol)) continue;
            const ageMs = Date.now() - s.openedAt;
            if (ageMs < 12_000) continue;
            if (autoClosingIdsRef.current.has(s.id)) continue;
            autoClosingIdsRef.current.add(s.id);
            const livePx = midsRef.current[s.symbol] || s.entryPx;
            const isRecent = ageMs < 6 * 60 * 60 * 1000;
            const exitPx = isRecent ? livePx : s.entryPx;
            const pnlEst = isRecent
              ? Number(((s.side === "LONG" ? exitPx - s.entryPx : s.entryPx - exitPx) * s.size).toFixed(4))
              : 0;
            const reason: "MANUAL" | "TP_HIT" | "SL_HIT" = !isRecent
              ? "MANUAL"
              : pnlEst > 0
              ? "TP_HIT"
              : "SL_HIT";
            closeDbSnap(s.id, exitPx, reason, {
              entryPxOverride: s.entryPx,
              grossPnlUsd: pnlEst,
              feeUsd: 0,
              pnlUsdOverride: pnlEst,
            })
              .then((r) => {
                if (r) {
                  applySession(r.session);
                  refreshGlobalTables("LIVE");
                }
              })
              .finally(() => autoClosingIdsRef.current.delete(s.id));
          }
        }
      }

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
                refreshGlobalTables("LIVE");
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
      if (lifetime) {
        setHlLifetime(lifetime);
        setHlFills(lifetime.rawFills);
      }
    },
    [applySession, refreshGlobalTables, sfxOn]
  );

  // Direct Browser-to-Hyperliquid Sub-100ms WebSocket (All 45 native + HIP-3 xyz prices + instant user fill push)
  useEffect(() => {
    const stopWs = startHyperliquidLiveStream(walletAddress, {
      onMids: (patch) => {
        midsRef.current = { ...midsRef.current, ...patch };
        setMids((prev) => ({ ...prev, ...patch }));
      },
      onUserStateEvent: () => {
        if (walletAddress) {
          void refreshAccountAndChains(walletAddress);
        }
      },
      onStatus: setWsConnected,
    });
    return stopWs;
  }, [walletAddress, refreshAccountAndChains]);

  // Direct Browser-to-Lighter Sub-50ms WebSocket (Exact Lighter Mark/Bid/Ask + Instant Position Push!)
  const activeLighterIdx = isSponsored
    ? kingSession?.slot.lighterAccountIndex ?? null
    : lighterAccount?.accountIndex ?? null;
  useEffect(() => {
    const stopLtWs = startLighterLiveStream(activeLighterIdx, {
      onMarks: (patch) => {
        setLighterMarks((prev) => ({ ...prev, ...patch }));
      },
      onAccountPatch: (patch) => {
        if (isSponsored) {
          setKingAccount((prev) =>
            prev
              ? {
                  ...prev,
                  collateral: patch.collateral ?? prev.collateral,
                  positions: patch.positions ?? prev.positions,
                }
              : prev
          );
        } else {
          setLighterAccount((prev) =>
            prev
              ? {
                  ...prev,
                  collateral: patch.collateral ?? prev.collateral,
                  positions: patch.positions ?? prev.positions,
                }
              : prev
          );
        }
      },
      onStatus: setLighterWsLive,
    });
    return stopLtWs;
  }, [activeLighterIdx, isSponsored]);

  // Handle Privy wallet session sync (Phone Email/Google/Telegram + Embedded Wallet!)
  const handlePrivyWalletReady = useCallback(
    async (session: ConnectedWalletSession | null) => {
      if (!session) return;
      setWalletSession(session);
      setConnectModalOpen(false);
      const guestId = getOrCreateGuestId();
      const ref = localStorage.getItem("snapperp_ref_by");
      const synced = await syncDbSession({
        walletAddress: session.address,
        guestId,
        referredBy: ref,
      });
      applySession(synced);
      refreshAccountAndChains(session.address);
    },
    [applySession, refreshAccountAndChains]
  );

  // Boot: Telegram expand, iOS/mobile audio unlock, EIP-6963 discovery, silent wallet restore, & DB sync
  useEffect(() => {
    window.Telegram?.WebApp?.ready?.();
    window.Telegram?.WebApp?.expand?.();
    const stopAudioUnlock = initAudioUnlock();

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
      const copyParam = qs.get("copy");
      if (copyParam) {
        const parts = copyParam.split("-");
        const sym = String(parts[0] || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const sideHint = String(parts[1] || "").toUpperCase();
        const vHint = String(parts[2] || "flagship").toLowerCase() as PlaybookVariantId;
        const validVariants: PlaybookVariantId[] = [
          "flagship",
          "micro",
          "split",
          "runner",
          "safe2x",
          "sniper",
          "probe",
          "fade",
        ];
        if (sym) {
          setSelectedSymbol(sym);
          if (validVariants.includes(vHint)) setVariantId(vHint);
          setShowOnboarding(false);
          setTab("cards");
          setSharedCopyNote(
            `Loaded shared ${sym} ${sideHint || ""} (${validVariants.includes(vHint) ? vHint : "flagship"})${refCode ? ` via ${refCode}` : ""} — review Stop/Target & tap Snap.`
          );
        }
      }
      if (snapParam && !copyParam) {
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

    return () => {
      stopDiscovery();
      stopAudioUnlock();
    };
  }, [applySession, refreshAccountAndChains, refreshGlobalTables]);

  // Listen for live account switches / disconnects on active EIP-1193 provider (mobile Safari background-safe!)
  useEffect(() => {
    if (!walletSession) return;
    const currentSession = walletSession;
    const prov = currentSession.provider;

    const onAccountsChanged = async (accounts: unknown) => {
      const list = Array.isArray(accounts) ? (accounts as string[]) : [];
      if (!list.length) {
        if (currentSession.connector === "walletconnect" && prov.session) return;
        setWalletSession(null);
        setHlAccount(null);
        setLighterAccount(null);
        setChainBalances(null);
        return;
      }
      const nextAddr = list[0] as Address;
      if (nextAddr.toLowerCase() === currentSession.address.toLowerCase()) return;
      const nextSession: ConnectedWalletSession = {
        ...currentSession,
        address: nextAddr,
        walletClient: buildWalletClient(nextAddr, prov),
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

    const onDisconnect = async () => {
      // Mobile Safari often emits transient socket events when switching apps to MetaMask/Rabby — verify before logging out!
      if (currentSession.connector === "walletconnect" && prov.session) return;
      try {
        const still = (await prov.request({ method: "eth_accounts" })) as string[];
        if (Array.isArray(still) && still.length > 0) return;
      } catch {
        // confirm genuine disconnect
      }
      setWalletSession(null);
      setHlAccount(null);
      setLighterAccount(null);
      setChainBalances(null);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        if (currentSession.connector === "walletconnect") {
          resumeWalletConnectRelay();
        }
        if (currentSession.address) {
          void refreshAccountAndChains(currentSession.address);
        }
      }
    };

    prov?.on?.("accountsChanged", onAccountsChanged);
    prov?.on?.("disconnect", onDisconnect);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      prov?.removeListener?.("accountsChanged", onAccountsChanged);
      prov?.removeListener?.("disconnect", onDisconnect);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [walletSession, applySession, refreshAccountAndChains]);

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
                playSfx("ratchet", sfxOn);
                toast.success(`${pos.symbol} (Practice) auto-ratcheted to BE+`);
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
                if (r.snap.pnlUsd > 0) {
                  playSfx("win", sfxOn);
                  confetti({ particleCount: 90, spread: 80, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
                  toast.success(`${pos.symbol} (Practice) hit target! ${fmtPnl(r.snap.pnlUsd)}`);
                  setSelectedReceiptId(r.snap.id);
                  setTab("wins");
                } else {
                  playSfx("loss", sfxOn);
                  toast(`${pos.symbol} (Practice) closed ${fmtPnl(r.snap.pnlUsd)}.`);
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
    const id = window.setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void refreshAccountAndChains(walletAddress);
      }
    }, 5_000);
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
    setWcUri(null);
    try {
      const sess = await connectWalletConnect((uri) => {
        setWcUri(uri);
        setBusyAction(null);
      });
      setWcUri(null);
      await finalizeWalletConnect(sess);
    } catch (e: unknown) {
      setWcUri(null);
      const msg = (e as Error)?.message || "WalletConnect cancelled";
      if (!/cancel|reset/i.test(msg)) toast.error(msg);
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
      toast.success(`Handle updated to ${updated.user.handle}!`);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Invalid handle");
      throw e;
    }
  }

  async function recoverStaleLighterKey(avoidKeyIndex?: number): Promise<LighterCredentials | null> {
    if (!walletAddress) return null;
    clearLighterCreds(walletAddress);
    setLighterCreds(null);
    if (!walletClient || !lighterAccount?.accountIndex) {
      toast.error("Lighter session key expired — tap Enable 1-Tap in Wallet to refresh (free, 0 gas).");
      setTab("wallet");
      return null;
    }
    toast("Refreshing your Lighter 1-Tap key on this device (1 free signature)...");
    const freshSlot = pickDeviceLighterKeyIndex(avoidKeyIndex);
    const { creds } = await activateLighterOneTapSession(
      walletClient,
      walletAddress,
      lighterAccount.accountIndex,
      freshSlot,
      walletSession?.provider ?? null
    );
    setLighterCreds(creds);
    return creds;
  }

  async function handleActivateLighterOneTap() {
    if (!walletClient || !walletAddress) {
      setConnectModalOpen(true);
      return;
    }
    if (!lighterAccount?.found || !lighterAccount.accountIndex) {
      toast.error(
        "No Lighter L2 account found yet — deposit >= $2 USDC in the Wallet tab first to activate your free L2 account!"
      );
      setTab("wallet");
      return;
    }
    setBusyAction("lt-onetap");
    try {
      const { creds } = await activateLighterOneTapSession(
        walletClient,
        walletAddress,
        lighterAccount.accountIndex,
        pickDeviceLighterKeyIndex(lighterCreds?.apiKeyIndex),
        walletSession?.provider ?? null
      );
      setLighterCreds(creds);
      userPickedVenueRef.current = true;
      setLiveVenue("lighter");
      playSfx("win", sfxOn);
      confetti({ particleCount: 75, spread: 75, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
      toast.success(
        `Lighter 0.00%-Fee 1-Tap ARMED (Key #${creds.apiKeyIndex})! Zero maker & taker fees forever.`
      );
      await refreshAccountAndChains(walletAddress);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Lighter 1-Tap registration cancelled");
    } finally {
      setBusyAction(null);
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
      const { txHash, feeUsd, isNewAccount } = await depositUsdcToLighterViaRelay(
        walletSession.provider,
        walletAddress,
        originChain,
        amountUsd,
        destination
      );
      playSfx("win", sfxOn);
      toast.success(
        isNewAccount
          ? `Sent $${amountUsd} via Lighter CCTP ($0 fee)! Auto-creating your free Lighter L2 account (~1–3 min) · auto-checking balance…`
          : `Deposited $${amountUsd} → ${destination === "lighter" ? "Lighter" : "Hyperliquid"} (~$${feeUsd} fee) · tx ${txHash.slice(0, 8)}…`
      );
      setTimeout(() => refreshAccountAndChains(walletAddress), 5000);
      if (isNewAccount) {
        // Live CCTP Auto-Arrival Poller (every 15s for 6 min) so user gets instant confetti when $5 lands!
        const startBal = lighterAccount?.available ?? 0;
        let polls = 0;
        const pollId = window.setInterval(async () => {
          polls++;
          if (polls > 24) {
            window.clearInterval(pollId);
            return;
          }
          try {
            const acc = await fetchLiveLighterAccount(walletAddress);
            if (acc.found && acc.available > startBal + 0.5) {
              window.clearInterval(pollId);
              setLighterAccount(acc);
              playSfx("win", sfxOn);
              confetti({ particleCount: 80, spread: 75, origin: { y: 0.65 }, colors: CONFETTI_COLORS });
              toast.success(
                `$${acc.available.toFixed(2)} arrived on your new Lighter #${acc.accountIndex} account! Tap Enable 0% to trade fee-free!`
              );
            }
          } catch {
            // ignore transient network hiccup
          }
        }, 15_000);
      }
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
      toast.success(`Withdrawal of $${amountUsd.toFixed(2)} USDC requested to Arbitrum.`);
      setTimeout(() => refreshAccountAndChains(walletAddress), 3500);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Withdrawal failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWithdrawHlRelay(amountUsd: number, destChain: "base" | "arbitrum") {
    if (!walletClient || !walletAddress) {
      setConnectModalOpen(true);
      return;
    }
    setBusyAction("withdraw");
    try {
      const res = await withdrawUsdcFromHlViaRelay(
        walletSession?.provider ?? null,
        walletClient,
        walletAddress,
        amountUsd,
        destChain
      );
      playSfx("win", sfxOn);
      toast.success(
        `Sent $${res.outAmountUsd} USDC to ${destChain === "base" ? "Base" : "Arbitrum"} (~$${res.feeUsd} fee, ~10s).`
      );
      setTimeout(() => refreshAccountAndChains(walletAddress), 5000);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Relay withdrawal failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWithdrawLighterRelay(amountUsd: number, destChain: "base" | "arbitrum") {
    if (!walletClient || !walletAddress) {
      setConnectModalOpen(true);
      return;
    }
    if (!lighterCreds) {
      toast("Enable your Lighter 1-Tap session key first to sign a withdrawal.");
      return;
    }
    setBusyAction("withdraw");
    try {
      const res = await withdrawUsdcFromLighterViaRelay(
        walletSession?.provider ?? null,
        walletClient,
        walletAddress,
        lighterCreds,
        amountUsd,
        destChain
      );
      playSfx("win", sfxOn);
      toast.success(
        `Lighter withdrawal queued: ~$${res.outAmountUsd} USDC arriving on ${destChain === "base" ? "Base" : "Arbitrum"} (~10s).`
      );
      setTimeout(() => refreshAccountAndChains(walletAddress), 5000);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Lighter withdrawal failed");
    } finally {
      setBusyAction(null);
    }
  }

  // Execute scalp (Practice OR Real Lighter 0%-Fee OR Real Hyperliquid L1!)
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
        toast.success(`Snapped ${plan.market.side} ${plan.market.symbol} (Practice).`);
        refreshGlobalTables("PAPER");
        setTab("live");
        return;
      }

      // SPONSORED TEAM DESK (/king — Server-Side Trading-Only Sub-Account, Withdrawals Locked)
      if (isSponsored && kingSession) {
        const ltFill = await executeKingSponsoredScalp(kingSession.sessionToken, plan);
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
            vibeTag: `Sponsored ${kingSession.slot.code}`,
            txHash: ltFill.entryTx.slice(0, 100),
          });
          if (res) applySession(res.session);
        }
        playSfx("snap", sfxOn);
        confetti({ particleCount: 90, spread: 80, origin: { y: 0.75 }, colors: CONFETTI_COLORS });
        setSnapMoment({ symbol: plan.market.symbol, side: plan.market.side, real: true });
        toast.success(
          `Sponsored ${plan.market.side} ${plan.market.symbol} filled @ $${ltFill.avgPx} (0% Fee).`
        );
        await Promise.all([refreshKingAccount(kingSession.sessionToken), refreshGlobalTables("LIVE")]);
        setTab("live");
        return;
      }

      // REAL MONEY MODE — STRICTLY SEPARATED FROM PRACTICE!
      if (!walletAddress) {
        toast("Login or connect your wallet to trade live USDC.");
        setConnectModalOpen(true);
        return;
      }

      if (liveVenue === "lighter") {
        let activeCreds = lighterCreds;
        if (!activeCreds) {
          if (walletClient && lighterAccount?.accountIndex) {
            activeCreds = await recoverStaleLighterKey();
          }
          if (!activeCreds) {
            toast("Enable your 1-Tap Lighter trading key in Wallet & Funds to scalp with 0.00% fees!");
            setTab("wallet");
            return;
          }
        }
        let ltFill;
        try {
          ltFill = await executeRealLighterScalp(activeCreds, plan);
        } catch (execErr) {
          if (isInvalidLighterKeyError(execErr)) {
            const refreshed = await recoverStaleLighterKey(activeCreds.apiKeyIndex);
            if (!refreshed) return;
            ltFill = await executeRealLighterScalp(refreshed, plan);
          } else {
            throw execErr;
          }
        }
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
        toast.success(`LIGHTER 0% FEE ${plan.market.side} ${plan.market.symbol} filled @ $${ltFill.avgPx}!`);
        await Promise.all([refreshAccountAndChains(walletAddress), refreshGlobalTables("LIVE")]);
        setTab("live");
      } else {
        if (plan.market.hlAssetIndex < 0) {
          toast(`${plan.market.symbol} is not listed on Hyperliquid — switch venue to Lighter!`);
          return;
        }
        if (!walletClient) {
          setConnectModalOpen(true);
          return;
        }
        if ((hlAccount?.accountValue ?? 0) < 1.5) {
          toast("Fund your Hyperliquid balance first in Wallet & Funds!");
          setTab("wallet");
          return;
        }
        if (!hlAccount?.oneTapEnabled) {
          toast("Enable Hyperliquid 1-Tap Agent in Wallet & Funds first!");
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
        toast.success(`LIVE HL ${plan.market.side} ${plan.market.symbol} filled @ $${fillRes.avgPx}!`);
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
      toast.success("Stop ratcheted to Breakeven+");
    }
  }

  async function handleClosePaper(id: string, exitPx: number) {
    const r = await closeDbSnap(id, exitPx, "MANUAL");
    if (r) {
      applySession(r.session);
      refreshGlobalTables("PAPER");
      if (r.snap.pnlUsd > 0) {
        playSfx("win", sfxOn);
        confetti({ particleCount: 95, spread: 82, origin: { y: 0.7 }, colors: CONFETTI_COLORS });
        toast.success(`Practice banked ${fmtPnl(r.snap.pnlUsd)}!`);
        setSharedSnap(null);
        setSelectedReceiptId(r.snap.id);
        setTab("wins");
      } else {
        playSfx("loss", sfxOn);
        toast(`Practice closed ${fmtPnl(r.snap.pnlUsd)}.`);
      }
    }
  }

  async function handleLockRealBe(pos: LiveHlPosition) {
    if (!walletClient || !walletAddress) return;
    setBusyAction(`be-${pos.coin}`);
    try {
      await ratchetRealStopToBreakeven(walletClient, walletAddress, pos, pxDecimalsMap[pos.coin] ?? 2);
      playSfx("ratchet", sfxOn);
      toast.success(`${pos.coin} HL stop ratcheted to Breakeven+`);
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
    if (isSponsored && kingSession) {
      setBusyAction(`lt-be-${pos.symbol}`);
      try {
        const matching = openSnaps.find(
          (s) => s.mode === "LIVE" && s.venue === "lighter" && s.symbol === pos.symbol
        );
        const tpPx =
          matching?.tpPx || (pos.side === "LONG" ? pos.avgEntry * 1.016 : pos.avgEntry * 0.984);
        const res = await ratchetKingSponsoredBe(kingSession.sessionToken, pos, tpPx);
        if (matching) {
          const updated = await lockDbSnapBe(matching.id, res.newSlPx);
          if (updated) applySession(updated.session);
        }
        playSfx("ratchet", sfxOn);
        toast.success(`Sponsored ${pos.symbol} stop moved to Breakeven+ ($${res.newSlPx}).`);
        await refreshKingAccount(kingSession.sessionToken);
      } catch (e: unknown) {
        toast.error((e as Error)?.message || "Sponsored BE+ ratchet failed");
      } finally {
        setBusyAction(null);
      }
      return;
    }
    if (!lighterCreds || !walletAddress) {
      toast("Enable your Lighter 0% trading key in Wallet first.");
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
      let res;
      try {
        res = await ratchetRealLighterBe(lighterCreds, pos, tpPx);
      } catch (rErr) {
        if (isInvalidLighterKeyError(rErr)) {
          const refreshed = await recoverStaleLighterKey(lighterCreds.apiKeyIndex);
          if (!refreshed) return;
          res = await ratchetRealLighterBe(refreshed, pos, tpPx);
        } else {
          throw rErr;
        }
      }
      if (matching) {
        const updated = await lockDbSnapBe(matching.id, res.newSlPx);
        if (updated) applySession(updated.session);
      }
      playSfx("ratchet", sfxOn);
      toast.success(`Lighter ${pos.symbol} OCO ratcheted to Breakeven+ ($${res.newSlPx}).`);
      await refreshAccountAndChains(walletAddress);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Lighter BE+ ratchet failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCloseLighter(pos: LiveLighterPosition) {
    const ltTick = lighterMarks[pos.symbol];
    const execMarkPx =
      pos.side === "LONG"
        ? ltTick?.bestBid || ltTick?.markPx || midsRef.current[pos.symbol] || pos.avgEntry
        : ltTick?.bestAsk || ltTick?.markPx || midsRef.current[pos.symbol] || pos.avgEntry;

    if (isSponsored && kingSession) {
      setBusyAction(`lt-close-${pos.symbol}`);
      try {
        const { exitPx } = await closeKingSponsoredPosition(kingSession.sessionToken, pos, execMarkPx);
        const pnlUsd = Number(
          ((pos.side === "LONG" ? exitPx - pos.avgEntry : pos.avgEntry - exitPx) * pos.size).toFixed(4)
        );
        const matching = openSnaps.find(
          (s) => s.mode === "LIVE" && s.venue === "lighter" && s.symbol === pos.symbol
        );
        if (matching) {
          const closed = await closeDbSnap(matching.id, exitPx, "MANUAL", {
            entryPxOverride: pos.avgEntry,
            grossPnlUsd: pnlUsd,
            feeUsd: 0,
            pnlUsdOverride: pnlUsd,
          });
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
        toast.success(`Closed Sponsored ${pos.symbol} @ $${exitPx.toFixed(2)} · ${fmtPnl(pnlUsd)}.`);
        await Promise.all([refreshKingAccount(kingSession.sessionToken), refreshGlobalTables("LIVE")]);
      } catch (e: unknown) {
        toast.error((e as Error)?.message || "Sponsored close failed");
      } finally {
        setBusyAction(null);
      }
      return;
    }
    if (!lighterCreds || !walletAddress) {
      toast("Enable your Lighter 0% trading key in Wallet first.");
      setTab("wallet");
      return;
    }
    setBusyAction(`lt-close-${pos.symbol}`);
    try {
      let closeRes;
      try {
        closeRes = await closeRealLighterPosition(lighterCreds, pos, execMarkPx);
      } catch (cErr) {
        if (isInvalidLighterKeyError(cErr)) {
          const refreshed = await recoverStaleLighterKey(lighterCreds.apiKeyIndex);
          if (!refreshed) return;
          closeRes = await closeRealLighterPosition(refreshed, pos, execMarkPx);
        } else {
          throw cErr;
        }
      }
      const { exitPx } = closeRes;
      const pnlUsd = Number(
        ((pos.side === "LONG" ? exitPx - pos.avgEntry : pos.avgEntry - exitPx) * pos.size).toFixed(4)
      );
      const matching = openSnaps.find(
        (s) => s.mode === "LIVE" && s.venue === "lighter" && s.symbol === pos.symbol
      );
      if (matching) {
        const closed = await closeDbSnap(matching.id, exitPx, "MANUAL", {
          entryPxOverride: pos.avgEntry,
          grossPnlUsd: pnlUsd,
          feeUsd: 0,
          pnlUsdOverride: pnlUsd,
        });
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
      toast.success(`Closed Lighter ${pos.symbol} (0% Fee) @ $${exitPx.toFixed(2)} · ${fmtPnl(pnlUsd)}.`);
      await Promise.all([refreshAccountAndChains(walletAddress), refreshGlobalTables("LIVE")]);
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Lighter close failed");
    } finally {
      setBusyAction(null);
    }
  }

  const effectiveLighterAccount = isSponsored ? kingAccount : lighterAccount;
  const paperOpens = openSnaps.filter((s) => s.mode === "PAPER");
  const liveLtOpens = (effectiveLighterAccount?.positions || []).filter((p) => p.size > 0);
  const liveCount =
    mode === "PAPER"
      ? paperOpens.length
      : (isSponsored ? 0 : hlAccount?.positions.length || 0) + liveLtOpens.length;
  const winsCount = closedSnaps.filter((t) => t.mode === mode && t.pnlUsd > 0).length;

  const activeVenueFreeUsd = isSponsored
    ? kingAccount?.available ?? kingSession?.slot.allocatedUsd ?? 5.1
    : liveVenue === "lighter"
      ? lighterAccount?.available ?? chainBalances?.lighterAvailable ?? 0
      : hlAccount?.accountValue ?? 0;

  const totalRealEquityUsd = isSponsored
    ? kingAccount?.collateral ?? kingSession?.slot.allocatedUsd ?? 5.1
    : (hlAccount?.accountValue ?? 0) +
      (lighterAccount?.collateral ?? chainBalances?.lighterCollateral ?? 0);

  // Venue-Exact Price Pool: uses Lighter's <50ms official WS mark_price when trading on Lighter, HL 100ms WS when on HL!
  const venueMids = useMemo(() => {
    if (mode === "LIVE" && (isSponsored || liveVenue === "lighter")) {
      const merged = { ...mids };
      for (const [sym, tick] of Object.entries(lighterMarks)) {
        if (tick.markPx > 0) merged[sym] = tick.markPx;
      }
      return merged;
    }
    return mids;
  }, [mode, isSponsored, liveVenue, mids, lighterMarks]);

  const activeMarket = useMemo(() => {
    const found = markets.find((m) => m.symbol === selectedSymbol) || markets[0] || null;
    if (!found) return null;
    const livePx = venueMids[found.symbol] || found.livePx;
    return { ...found, livePx };
  }, [markets, selectedSymbol, venueMids]);

  const activeChartPlan = useMemo(() => {
    if (!activeMarket) return null;
    const maxCap =
      mode === "LIVE" && activeVenueFreeUsd > 0
        ? Math.max(12, activeVenueFreeUsd * Math.min(activeMarket.maxLeverage || 10, 8) * 0.85)
        : undefined;
    const feeBpsRt = mode === "LIVE" && liveVenue === "hyperliquid" ? 8.64 : 0;
    if (variantId !== "flagship") {
      const variants = buildAssetPlaybookVariants(activeMarket, riskUsd, maxCap, feeBpsRt);
      const found = variants.find((v) => v.id === variantId);
      if (found) return found.plan;
    }
    return buildScalpPlan(activeMarket, riskUsd, maxCap, { targetR, feeBpsRoundTrip: feeBpsRt });
  }, [activeMarket, riskUsd, targetR, variantId, mode, liveVenue, activeVenueFreeUsd]);

  // Opt-In Sub-100ms Auto-Guard BE+ Ratchet for LIVE Hyperliquid & Lighter Positions!
  useEffect(() => {
    if (!autoBeEnabled || mode !== "LIVE" || !walletAddress) return;

    // 1) Guard Live Hyperliquid Positions (requires 1-Tap agent armed!)
    if (hlAccount?.oneTapEnabled && walletClient && hlAccount.positions.length > 0) {
      for (const pos of hlAccount.positions) {
        const key = `hl-${pos.coin}-${pos.entryPx.toPrecision(5)}`;
        if (autoBeFiredRef.current.has(key)) continue;
        const mid = mids[pos.coin] || pos.markPx;
        if (!mid || !pos.entryPx) continue;
        const match = openSnaps.find((s) => s.mode === "LIVE" && s.symbol === pos.coin);
        const isLong = pos.side === "LONG";
        const triggerPx = match?.beTriggerPx
          ? match.beTriggerPx
          : isLong
            ? pos.entryPx * 1.009
            : pos.entryPx * 0.991;
        const hit = isLong ? mid >= triggerPx : mid <= triggerPx;
        if (hit && !match?.beLocked) {
          autoBeFiredRef.current.add(key);
          const pxDec = pxDecimalsMap[pos.coin] ?? 2;
          ratchetRealStopToBreakeven(walletClient, walletAddress, pos, pxDec)
            .then(() => {
              playSfx("win", sfxOn);
              toast.success(`Auto-Guard locked BE+ on HL ${pos.coin}! Trade is now risk-free!`);
              void refreshAccountAndChains(walletAddress);
            })
            .catch(() => {
              autoBeFiredRef.current.delete(key);
            });
        }
      }
    }

    // 2) Guard Live Lighter 0%-Fee Positions (requires Lighter browser key armed!)
    if (lighterCreds && lighterAccount?.positions.length) {
      for (const pos of lighterAccount.positions) {
        if (pos.size <= 0) continue;
        const key = `lt-${pos.symbol}-${pos.avgEntry.toPrecision(5)}`;
        if (autoBeFiredRef.current.has(key)) continue;
        const mid = lighterMarks[pos.symbol]?.markPx || mids[pos.symbol] || 0;
        if (!mid || !pos.avgEntry) continue;
        const match = openSnaps.find((s) => s.mode === "LIVE" && s.symbol === pos.symbol);
        const isLong = pos.side === "LONG";
        const triggerPx = match?.beTriggerPx
          ? match.beTriggerPx
          : isLong
            ? pos.avgEntry * 1.009
            : pos.avgEntry * 0.991;
        const hit = isLong ? mid >= triggerPx : mid <= triggerPx;
        if (hit && !match?.beLocked) {
          autoBeFiredRef.current.add(key);
          const tpPx = match?.tpPx || (isLong ? pos.avgEntry * 1.022 : pos.avgEntry * 0.978);
          ratchetRealLighterBe(lighterCreds, pos, tpPx)
            .then(({ newSlPx }) => {
              playSfx("win", sfxOn);
              toast.success(`Auto-Guard locked Lighter BE+ ($${newSlPx}) on ${pos.symbol}!`);
              void refreshAccountAndChains(walletAddress);
            })
            .catch(() => {
              autoBeFiredRef.current.delete(key);
            });
        }
      }
    }
  }, [
    autoBeEnabled,
    mode,
    walletAddress,
    walletClient,
    hlAccount,
    lighterAccount,
    lighterCreds,
    mids,
    openSnaps,
    pxDecimalsMap,
    sfxOn,
    refreshAccountAndChains,
  ]);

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

  return (
    <div
      className={`min-h-full w-full overflow-x-clip transition-colors duration-200 ${
        isMobileWinsDark
          ? "bg-ink lg:bg-transparent"
          : isLiveMode
            ? "live-desk-bg"
            : "practice-arena-bg"
      }`}
    >
      {HAS_PRIVY && (
        <PrivySyncBridge
          externalWalletActive={Boolean(walletSession && walletSession.connector !== "privy")}
          onControls={setPrivyControls}
          onPrivyWalletReady={handlePrivyWalletReady}
        />
      )}

      {/* TOP MODE ISOLATION RIBBON */}
      <div
        className={`w-full border-b-[2.5px] border-ink px-3 py-1.5 text-[11px] sm:text-[11.5px] font-black flex items-center justify-between sm:justify-center gap-2 ${
          isLiveMode ? "bg-ink text-white" : "bg-lemon text-ink"
        }`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          {isSponsored && kingSession ? (
            <>
              <Lock className="w-3.5 h-3.5 text-lemon shrink-0" />
              <span className="truncate">
                SPONSORED TEAM DESK · {kingSession.slot.label} · ${totalRealEquityUsd.toFixed(2)}
                <span className="hidden sm:inline"> (Lighter 0% Fee · Withdrawals Locked)</span>
              </span>
            </>
          ) : isLiveMode ? (
            <>
              <span className="w-2 h-2 rounded-full bg-long animate-pulse shrink-0" />
              <span className="truncate">
                LIVE DESK · ${totalRealEquityUsd.toFixed(2)}
                <span className="hidden sm:inline"> (0% Fee Lighter + Hyperliquid)</span>
              </span>
            </>
          ) : (
            <span className="truncate">
              PRACTICE ARENA · ${(dbUser?.paperCash ?? 1000).toFixed(0)} SIMULATED
              <span className="hidden sm:inline"> · ZERO RISK</span>
            </span>
          )}
        </span>
        {isSponsored ? (
          <button
            onClick={() => openAccessView("king")}
            className="shrink-0 px-2.5 py-0.5 rounded-full border-2 border-ink text-[10.5px] font-black press bg-lemon text-ink"
          >
            Slot #{kingSession?.slot.slotNum}
          </button>
        ) : (
          <button
            onClick={() => setMode(isLiveMode ? "PAPER" : "LIVE")}
            className={`shrink-0 px-2.5 py-0.5 rounded-full border-2 border-ink text-[10.5px] font-black press ${
              isLiveMode ? "bg-lemon text-ink" : "bg-ink text-long"
            }`}
          >
            {isLiveMode ? "Practice" : "Live USDC →"}
          </button>
        )}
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
              <button
                onClick={() => {
                  setTab("cards");
                  if (window.location.pathname !== "/") window.history.replaceState({}, "", "/");
                }}
                className="bg-transparent border-0 p-0 active:scale-95 transition-transform"
                aria-label="Home"
              >
                <Teddy size={46} mood={headerMood} />
              </button>
              <div>
                <div className="font-display font-bold text-[22px] leading-none tracking-tight flex items-center gap-2">
                  SnapPerp
                  <span
                    className={`hidden sm:inline-block text-[10px] font-black px-2 py-0.5 rounded-full border-2 border-ink ${
                      isSponsored
                        ? "bg-lemon text-ink"
                        : isLiveMode
                          ? "bg-long text-ink"
                          : "bg-lilac text-ink"
                    }`}
                  >
                    {isSponsored ? "SPONSORED" : isLiveMode ? "LIVE DESK" : "PRACTICE"}
                  </span>
                </div>
                <div className="text-[11.5px] text-muted font-extrabold mt-0.5">
                  {isSponsored
                    ? `${kingSession?.slot.label || "Team Slot"} · Lighter $${(kingAccount?.collateral ?? kingSession?.slot.allocatedUsd ?? 5.1).toFixed(2)} · 0% Fee`
                    : isLiveMode
                      ? `${dbUser?.handle || "Trader"} · LT $${(lighterAccount?.collateral ?? 0).toFixed(2)} · HL $${(hlAccount?.accountValue ?? 0).toFixed(2)}`
                      : `${dbUser?.handle || "Trader"} · $${(dbUser?.paperCash ?? 1000).toFixed(0)} play USDC`}
                </div>
              </div>
            </div>

            {/* Desktop Center Nav Pills */}
            <div className="hidden lg:flex items-center gap-1.5 bg-white p-1.5 rounded-full border-[2.5px] border-ink shadow-[4px_4px_0_#16122b]">
              {[
                { id: "cards" as const, label: isLiveMode ? "Trade" : "Practice" },
                { id: "live" as const, label: liveCount > 0 ? `Open (${liveCount})` : "Open" },
                { id: "wins" as const, label: "History" },
                { id: "wallet" as const, label: isLiveMode ? "Wallet" : "Account" },
                { id: "access" as const, label: "Bonus & Vault" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    playSfx("tap", sfxOn);
                    if (t.id === "access") openAccessView(accessSection);
                    else {
                      setTab(t.id);
                      if (window.location.pathname !== "/") window.history.replaceState({}, "", "/");
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-full font-display font-bold text-sm transition-colors ${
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
              <button
                onClick={() => {
                  const next: Theme = theme === "dark" ? "light" : "dark";
                  setTheme(next);
                  applyTheme(next, true);
                }}
                title={theme === "dark" ? "Switch to Day Mode" : "Switch to Dark Mode"}
                className="w-9 h-9 rounded-full bg-white text-ink sticker-sm press flex items-center justify-center"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                onClick={() => {
                  setSfxOn((s) => {
                    const next = !s;
                    if (next) playSfx("sparkle", true);
                    return next;
                  });
                }}
                title={sfxOn ? "Mute sounds" : "Enable cute sounds"}
                className="w-9 h-9 rounded-full bg-white text-ink sticker-sm press flex items-center justify-center"
              >
                {sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-muted" />}
              </button>
              <StreakPill streak={dbUser?.streak ?? 0} />
            </div>
          </div>

          {/* Mobile / Quick Status Chips */}
          <div className="flex items-center gap-1.5 pt-2.5 overflow-x-auto no-scrollbar">
            {walletAddress ? (
              <button onClick={() => setTab("wallet")} className="chip bg-white font-mono text-[11px] press">
                {walletSession?.walletName ? `${walletSession.walletName} · ` : ""}
                {shortAddr(walletAddress)}
              </button>
            ) : !isSponsored ? (
              <button
                onClick={() => setConnectModalOpen(true)}
                disabled={busyAction === "connect"}
                className="chip bg-lemon press"
              >
                Connect / Login
              </button>
            ) : null}

            {isLiveMode && !isSponsored && (
              <div className="inline-flex items-center gap-1 bg-white p-0.5 rounded-full border-2 border-ink shrink-0">
                <button
                  onClick={() => {
                    userPickedVenueRef.current = true;
                    setLiveVenue("hyperliquid");
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition-colors ${
                    liveVenue === "hyperliquid" ? "bg-aqua text-ink border border-ink" : "text-muted"
                  }`}
                >
                  HL ${(hlAccount?.accountValue ?? 0).toFixed(2)}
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
                  Lighter 0% · ${(lighterAccount?.collateral ?? 0).toFixed(2)}
                </button>
              </div>
            )}

            <button
              onClick={() => openAccessView("bonus")}
              className={`chip press inline-flex items-center gap-1 ${
                tab === "access" ? "bg-long text-ink" : "bg-white text-ink"
              }`}
            >
              <Gift className="w-3 h-3" /> $5 Bonus
            </button>

            <button
              onClick={() => openAccessView("king")}
              className={`chip press inline-flex items-center gap-1 ${
                isSponsored ? "bg-ink text-lemon" : "bg-white text-muted"
              }`}
            >
              <KeyRound className="w-3 h-3" /> {isSponsored ? `Slot #${kingSession?.slot.slotNum}` : "Team"}
            </button>

            <button onClick={() => setTab("wallet")} className="chip bg-white ml-auto press">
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
                  <TealHero
                    {...buildTedHeroStatus({
                      markets,
                      openPositionLabel:
                        mode === "LIVE"
                          ? liveLtOpens[0]
                            ? `${liveLtOpens[0].symbol} ${liveLtOpens[0].side}`
                            : hlAccount?.positions[0]
                              ? `${hlAccount.positions[0].coin} ${hlAccount.positions[0].side}`
                              : null
                          : paperOpens[0]
                            ? `${paperOpens[0].symbol} ${paperOpens[0].side}`
                            : null,
                      openPositionPnl:
                        mode === "LIVE"
                          ? liveLtOpens[0]?.uPnL ?? hlAccount?.positions[0]?.uPnL ?? 0
                          : paperOpens[0]
                            ? ((paperOpens[0].side === "LONG"
                                ? (mids[paperOpens[0].symbol] || paperOpens[0].entryPx) - paperOpens[0].entryPx
                                : paperOpens[0].entryPx - (mids[paperOpens[0].symbol] || paperOpens[0].entryPx)) *
                              paperOpens[0].size)
                            : 0,
                      handle: dbUser?.handle,
                    })}
                    winsToday={
                      dbUser?.paperStats?.wins ??
                      closedSnaps.filter((s) => s.mode === "PAPER" && s.pnlUsd > 0).length
                    }
                    goal={3}
                    onJar={() => setTab("wallet")}
                  />

                  <FreshSnaps
                    snaps={recentGlobalSnaps}
                    me={dbUser?.handle}
                    myLast={closedSnaps.find((s) => s.mode === mode && s.pnlUsd > 0) || null}
                    onOpen={(s) => {
                      setSharedSnap(s);
                      setTab("wins");
                    }}
                    onOpenMine={() => {
                      const mine = closedSnaps.find((s) => s.mode === mode && s.pnlUsd > 0);
                      if (mine) {
                        setSharedSnap(null);
                        setSelectedReceiptId(mine.id);
                        setTab("wins");
                      } else {
                        setTab("cards");
                      }
                    }}
                  />

                  {activeMarket && activeChartPlan && (
                    <div className="lg:hidden px-4 sm:px-5 pt-1.5">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-black text-muted">
                          Live Chart · {activeMarket.symbol}-PERP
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
                          side={activeChartPlan.market.side}
                          wsLive={wsConnected}
                          compact
                        />
                      )}
                    </div>
                  )}

                  <SwipeCardDeck
                    markets={markets}
                    selectedSymbol={selectedSymbol}
                    onSelectSymbol={setSelectedSymbol}
                    mids={venueMids}
                    loading={loadingWalls}
                    mode={mode}
                    isSponsored={isSponsored}
                    sponsoredLabel={kingSession?.slot.label}
                    userRefCode={dbUser?.refCode || "SNAPPERP"}
                    sharedCopyNote={sharedCopyNote}
                    onClearSharedCopy={() => {
                      setSharedCopyNote(null);
                      if (window.location.search.includes("copy=")) window.history.replaceState({}, "", "/");
                    }}
                    liveVenue={isSponsored ? "lighter" : liveVenue}
                    lighterAvailable={effectiveLighterAccount?.available ?? chainBalances?.lighterAvailable ?? 0}
                    hasLighterKey={isSponsored || Boolean(lighterCreds)}
                    onActivateLighterOneTap={handleActivateLighterOneTap}
                    liveAccountValue={activeVenueFreeUsd}
                    riskUsd={riskUsd}
                    setRiskUsd={setRiskUsd}
                    targetR={targetR}
                    setTargetR={setTargetR}
                    variantId={variantId}
                    setVariantId={setVariantId}
                    busy={busySnap || busyAction === "lt-onetap"}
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
                openLiveSnaps={openSnaps.filter((s) => s.mode === "LIVE")}
                hlAccount={isSponsored ? null : hlAccount}
                lighterAccount={effectiveLighterAccount}
                mids={mids}
                lighterMarks={lighterMarks}
                lighterWsLive={lighterWsLive}
                pxDecimalsMap={pxDecimalsMap}
                busyAction={busyAction}
                autoBeEnabled={autoBeEnabled}
                onToggleAutoBe={() => {
                  setAutoBeEnabled((prev) => {
                    const next = !prev;
                    try {
                      localStorage.setItem("snapperp_auto_be_v1", next ? "1" : "0");
                    } catch {
                      // ignore
                    }
                    toast(
                      next
                        ? "Auto-Guard BE+ ON — locks Breakeven+ automatically at +0.95R."
                        : "Auto-Guard BE+ paused — manual Lock BE+ still available."
                    );
                    return next;
                  });
                }}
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

            {tab === "access" && (
              <KingBonusView
                initialSection={accessSection}
                userId={dbUser?.id || getOrCreateGuestId()}
                walletAddress={walletAddress}
                kingSession={kingSession}
                kingAccount={kingAccount}
                onOpenConnectModal={() => setConnectModalOpen(true)}
                onKingActivated={(session, account) => {
                  setKingSession(session);
                  setKingAccount(account);
                  setMode("LIVE");
                  setLiveVenue("lighter");
                }}
                onKingExit={() => {
                  saveKingSession(null);
                  setKingSession(null);
                  setKingAccount(null);
                  toast("Exited Sponsored Team Mode.");
                }}
                onStartTrading={() => {
                  setTab("cards");
                  window.history.replaceState({}, "", "/");
                }}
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
              <WalletPlayView
                mode={mode}
                setMode={setMode}
                isSponsored={isSponsored}
                sponsoredLabel={kingSession?.slot.label}
                user={dbUser}
                openPaperSnaps={paperOpens}
                mids={mids}
                closedSnaps={closedSnaps}
                walletAddress={walletAddress}
                walletName={walletSession?.walletName ?? null}
                hlAccount={hlAccount}
                lighterAccount={effectiveLighterAccount}
                lighterCreds={lighterCreds}
                chainBalances={chainBalances}
                busyAction={busyAction}
                onSaveHandle={handleSaveHandle}
                onOpenConnectModal={() => setConnectModalOpen(true)}
                onDisconnectWallet={handleDisconnectWallet}
                onActivateLighterOneTap={handleActivateLighterOneTap}
                onSaveLighterCreds={(creds) => {
                  if (!walletAddress) return;
                  saveLighterCreds(walletAddress, creds);
                  setLighterCreds(loadLighterCreds(walletAddress));
                  setLiveVenue("lighter");
                  playSfx("win", sfxOn);
                  toast.success(`Lighter 0%-Fee Key #${creds.apiKeyIndex} armed in your browser!`);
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
                onWithdrawHlRelay={handleWithdrawHlRelay}
                onWithdrawLighterRelay={handleWithdrawLighterRelay}
                onRefreshBalances={async () => {
                  if (isSponsored && kingSession) {
                    await refreshKingAccount(kingSession.sessionToken);
                    toast.success("Sponsored balances refreshed.");
                  } else if (walletAddress) {
                    await refreshAccountAndChains(walletAddress);
                    toast.success("Balances refreshed.");
                  }
                }}
                onResetPaper={async () => {
                  if (dbUser) {
                    const s = await resetDbPaper(dbUser.id);
                    applySession(s);
                    playSfx("pop", sfxOn);
                    toast("Fresh $1,000 play balance ready.");
                  }
                }}
                onGoCards={() => setTab("cards")}
                onOpenAccess={openAccessView}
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
                side={activeChartPlan.market.side}
                wsLive={wsConnected}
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

        <BottomNav
          tab={tab}
          setTab={(t) => {
            playSfx("tap", sfxOn);
            setTab(t);
          }}
          liveCount={liveCount}
          winsCount={winsCount}
        />

        <WalletConnectModal
          open={connectModalOpen}
          onClose={() => {
            setWcUri(null);
            setConnectModalOpen(false);
          }}
          discoveredWallets={discoveredWallets}
          privyAvailable={HAS_PRIVY && privyOriginAllowed}
          privyReady={Boolean(privyControls?.ready)}
          privyAuthenticated={Boolean(privyControls?.authenticated)}
          busy={busyAction === "connect"}
          wcUri={wcUri}
          onCancelWc={() => {
            setWcUri(null);
            setBusyAction(null);
          }}
          onPrivyLogin={() => {
            if (!privyControls?.ready) {
              toast("Instant login is still initializing — try again in a second or use WalletConnect.");
              return;
            }
            setConnectModalOpen(false);
            try {
              if (privyControls.authenticated) {
                void privyControls.ensureSession();
                toast("Reconnecting your Privy wallet…");
              } else {
                privyControls.login();
              }
            } catch (e: unknown) {
              toast.error((e as Error)?.message || "Login prompt failed — try Reset cached wallet session.");
            }
          }}
          onSelectInjected={handleSelectInjected}
          onSelectWalletConnect={handleSelectWalletConnect}
          onResetWalletCache={() => {
            resetWalletCache();
            if (privyControls?.authenticated) {
              void privyControls.logout().catch(() => {});
            }
            setWalletSession(null);
            toast.success("Wallet cache cleared — you can connect cleanly now.");
          }}
        />

        {showOnboarding && (
          <Onboarding
            onDone={() => {
              playSfx("sparkle", sfxOn);
              setShowOnboarding(false);
            }}
            onConnectWallet={() => {
              playSfx("tap", sfxOn);
              setConnectModalOpen(true);
            }}
          />
        )}

        <SnapMoment moment={snapMoment} onDone={() => setSnapMoment(null)} />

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
              maxWidth: 360,
              wordBreak: "break-word",
            },
          }}
        />
      </div>
    </div>
  );
}

export default App;
