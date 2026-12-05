import { ExchangeClient, HttpTransport, InfoClient } from "@nktkas/hyperliquid";
import { type Address, type WalletClient } from "viem";
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { formatHlPrice, type ComputedScalpPlan } from "./wall-scanner";
import type { Eip1193Provider } from "./wallet";

/**
 * Ensures any mobile wallet (MetaMask Mobile, Rabby, WalletConnect, Privy embedded wallet)
 * is switched to Arbitrum One (0xa4b1) BEFORE EIP-712 HyperliquidSignTransaction actions
 * (approveAgent, approveBuilderFee, setReferrer, withdraw3) so chainId mismatch NEVER fails!
 */
async function ensureArbitrumChain(provider?: Eip1193Provider | null): Promise<void> {
  if (!provider?.request) return;
  try {
    const cur = (await provider.request({ method: "eth_chainId" })) as string | number;
    const curNum = typeof cur === "string" ? parseInt(cur, 16) : Number(cur);
    if (curNum === 42161) return;
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0xa4b1" }],
    });
  } catch (err: any) {
    if (err?.code === 4902) {
      try {
        await provider.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: "0xa4b1",
              chainName: "Arbitrum One",
              nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
              rpcUrls: ["https://arb1.arbitrum.io/rpc"],
              blockExplorerUrls: ["https://arbiscan.io"],
            },
          ],
        });
      } catch {
        // non-fatal for wallets that sign typedData without chain switch
      }
    }
  }
}

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";
const PERSISTED_AGENT_KEY = "snapperp_hl_agent_v2";
const LEGACY_SESSION_KEY = "snapperp_hl_session_agent_v1";

export const BUILDER_ADDRESS = (
  (import.meta.env.VITE_BUILDER_ADDRESS as string | undefined) || ZERO_ADDR
).toLowerCase() as Address;

export const BUILDER_FEE_BPS = Number(import.meta.env.VITE_BUILDER_FEE_BPS || 3); // 3 bps = 0.03%
export const DEFAULT_REFERRAL_CODE = String(import.meta.env.VITE_HL_REFERRAL_CODE || "SNAPPERP");
export const LIGHTER_REF_URL = String(import.meta.env.VITE_LIGHTER_REF_URL || "https://app.lighter.xyz");

export interface LiveHlPosition {
  coin: string;
  assetIndex: number;
  side: "LONG" | "SHORT";
  size: number;
  entryPx: number;
  markPx: number;
  uPnL: number;
  leverage: number;
  liqPx: number | null;
}

export interface LiveHlAccountState {
  address: Address;
  isUnified: boolean;
  accountValue: number;
  withdrawable: number;
  perpAccountValue: number;
  spotUsdcTotal: number;
  spotUsdcAvailable: number;
  marginUsed: number;
  totalUpnl: number;
  builderApproved: boolean;
  approvedFeeRate: number;
  oneTapEnabled: boolean;
  onChainAgentActive: boolean;
  positions: LiveHlPosition[];
  openOrdersCount: number;
}

const transport = new HttpTransport();
export const hlInfo = new InfoClient({ transport });

function getStoredSessionAgent(masterAddr: Address): PrivateKeyAccount | null {
  const key = `${PERSISTED_AGENT_KEY}_${masterAddr.toLowerCase()}`;
  const legacyKey = `${LEGACY_SESSION_KEY}_${masterAddr.toLowerCase()}`;
  try {
    const raw = localStorage.getItem(key) || sessionStorage.getItem(legacyKey);
    if (raw && /^0x[a-fA-F0-9]{64}$/.test(raw)) {
      if (!localStorage.getItem(key)) localStorage.setItem(key, raw);
      return privateKeyToAccount(raw as `0x${string}`);
    }
  } catch {
    // ignore storage restrictions
  }
  return null;
}

function saveSessionAgent(masterAddr: Address, pk: `0x${string}`): PrivateKeyAccount {
  const key = `${PERSISTED_AGENT_KEY}_${masterAddr.toLowerCase()}`;
  try {
    localStorage.setItem(key, pk);
  } catch {
    sessionStorage.setItem(`${LEGACY_SESSION_KEY}_${masterAddr.toLowerCase()}`, pk);
  }
  return privateKeyToAccount(pk);
}

export function clearSessionAgent(masterAddr: Address): void {
  try {
    localStorage.removeItem(`${PERSISTED_AGENT_KEY}_${masterAddr.toLowerCase()}`);
    sessionStorage.removeItem(`${LEGACY_SESSION_KEY}_${masterAddr.toLowerCase()}`);
  } catch {
    // ignore
  }
}

function getTradingSigner(masterAddr: Address, walletClient: WalletClient): any {
  const sessionAcc = getStoredSessionAgent(masterAddr);
  return sessionAcc || walletClient;
}

async function hlInfoRaw<T>(payload: Record<string, unknown>): Promise<T | null> {
  try {
    const r = await fetch("https://api.hyperliquid.xyz/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Fetches COMPLETE Hyperliquid account state:
 * - Supports Hyperliquid Unified Account (spotClearinghouseState USDC used as Perps margin!)
 * - Supports Classic Perps + Spot accounts (surfaces spotUsdcAvailable for 1-tap Spot->Perps move)
 * - Verifies on-chain extraAgents so 1-Tap session persists across page reloads!
 */
export async function fetchRealHlAccount(
  address: Address,
  mids: Record<string, number>,
  assetIndexMap: Record<string, number>
): Promise<LiveHlAccountState> {
  const [state, xyzState, spotState, abstraction, extraAgents, openOrders, xyzOpenOrders, maxFee] =
    await Promise.all([
      hlInfo.clearinghouseState({ user: address }),
      hlInfoRaw<any>({ type: "clearinghouseState", user: address, dex: "xyz" }),
      hlInfoRaw<{ balances?: Array<{ coin: string; total: string; hold: string }> }>({
        type: "spotClearinghouseState",
        user: address,
      }),
      hlInfoRaw<string>({ type: "userAbstraction", user: address }),
      hlInfoRaw<Array<{ name?: string; address: string; validUntil?: number }>>({
        type: "extraAgents",
        user: address,
      }),
      hlInfo.openOrders({ user: address }),
      hlInfoRaw<any[]>({ type: "openOrders", user: address, dex: "xyz" }),
      BUILDER_ADDRESS !== ZERO_ADDR
        ? hlInfo.maxBuilderFee({ user: address, builder: BUILDER_ADDRESS }).catch(() => 0)
        : Promise.resolve(0),
    ]);

  const positions: LiveHlPosition[] = [];
  let totalUpnl = 0;

  const xyzDisplayMap: Record<string, string> = {
    "xyz:GOLD": "XAU",
    "xyz:SILVER": "XAG",
    "xyz:NVDA": "NVDA",
    "xyz:TSLA": "TSLA",
    "xyz:PLTR": "PLTR",
    "xyz:COIN": "COIN",
    "xyz:MSTR": "MSTR",
    "xyz:AAPL": "AAPL",
  };

  const ingestPositions = (apList: any[]) => {
    for (const ap of apList || []) {
      const p = ap.position;
      const szi = Number(p.szi || 0);
      if (szi === 0) continue;
      const rawCoin = String(p.coin || "");
      const displayCoin = xyzDisplayMap[rawCoin] || rawCoin;
      const entryPx = Number(p.entryPx || 0);
      const markPx = mids[displayCoin] || mids[rawCoin] || entryPx;
      const uPnL = Number(p.unrealizedPnl || 0);
      totalUpnl += uPnL;
      positions.push({
        coin: displayCoin,
        assetIndex: assetIndexMap[displayCoin] ?? assetIndexMap[rawCoin] ?? 0,
        side: szi > 0 ? "LONG" : "SHORT",
        size: Math.abs(szi),
        entryPx,
        markPx,
        uPnL,
        leverage: Number(p.leverage?.value || 1),
        liqPx: p.liquidationPx ? Number(p.liquidationPx) : null,
      });
    }
  };

  ingestPositions(state.assetPositions || []);
  ingestPositions(xyzState?.assetPositions || []);

  const usdcSpot = (spotState?.balances || []).find((b) => b.coin === "USDC");
  const spotUsdcTotal = Number(usdcSpot?.total || 0);
  const spotUsdcHold = Number(usdcSpot?.hold || 0);
  const spotUsdcAvailable = Math.max(0, spotUsdcTotal - spotUsdcHold);

  const perpAccountValue =
    Number(state.marginSummary?.accountValue || 0) +
    Number(xyzState?.marginSummary?.accountValue || 0);
  const perpWithdrawable =
    Number(state.withdrawable || 0) + Number(xyzState?.withdrawable || 0);
  const isUnified = abstraction === "unifiedAccount";

  const accountValue = isUnified
    ? Number((spotUsdcTotal + perpAccountValue).toFixed(2))
    : Number(perpAccountValue.toFixed(2));
  const withdrawable = isUnified
    ? Number(Math.max(spotUsdcAvailable, perpWithdrawable).toFixed(2))
    : Number(perpWithdrawable.toFixed(2));

  const localAgent = getStoredSessionAgent(address);
  const now = Date.now();
  const activeAgents = Array.isArray(extraAgents)
    ? extraAgents.filter((a) => !a.validUntil || Number(a.validUntil) > now)
    : [];
  const onChainAgentActive = activeAgents.some(
    (a) => a.name === "SnapPerp1Tap" || (localAgent && a.address.toLowerCase() === localAgent.address.toLowerCase())
  );
  const localAgentMatchesOnChain = Boolean(
    localAgent &&
      activeAgents.some((a) => a.address.toLowerCase() === localAgent.address.toLowerCase())
  );

  const approvedFeeRate = Number(maxFee || 0);
  return {
    address,
    isUnified,
    accountValue,
    withdrawable,
    perpAccountValue: Number(perpAccountValue.toFixed(2)),
    spotUsdcTotal: Number(spotUsdcTotal.toFixed(2)),
    spotUsdcAvailable: Number(spotUsdcAvailable.toFixed(2)),
    marginUsed:
      Number(state.marginSummary?.totalMarginUsed || 0) +
      Number(xyzState?.marginSummary?.totalMarginUsed || 0),
    totalUpnl: Number(totalUpnl.toFixed(2)),
    builderApproved: BUILDER_ADDRESS === ZERO_ADDR || approvedFeeRate >= BUILDER_FEE_BPS * 10,
    approvedFeeRate,
    oneTapEnabled: localAgentMatchesOnChain,
    onChainAgentActive,
    positions,
    openOrdersCount: (openOrders || []).length + (Array.isArray(xyzOpenOrders) ? xyzOpenOrders.length : 0),
  };
}

/**
 * Enables persistent 1-Tap Zero-Popup Scalping on Hyperliquid L1:
 * 1) Generates a trading-only ephemeral key stored strictly in user's browser localStorage
 * 2) Approves that agent key on-chain (trading ONLY — cannot withdraw!)
 * 3) Approves SnapPerp's 3 bps Builder Code if not yet approved
 */
export async function enableOneTapTrading(
  provider: Eip1193Provider | null,
  walletClient: WalletClient,
  masterAddr: Address,
  needsBuilderApproval: boolean
): Promise<{ agentAddress: Address; builderApproved: boolean }> {
  await ensureArbitrumChain(provider);
  const masterExch = new ExchangeClient({ transport, wallet: walletClient as any });
  const pk = generatePrivateKey();
  const agentAcc = privateKeyToAccount(pk);

  await masterExch.approveAgent({
    agentAddress: agentAcc.address,
    agentName: "SnapPerp1Tap",
  });
  saveSessionAgent(masterAddr, pk);

  let builderApproved = !needsBuilderApproval;
  if (needsBuilderApproval && BUILDER_ADDRESS !== ZERO_ADDR) {
    try {
      const pctRate = `${(BUILDER_FEE_BPS / 100).toFixed(2)}%`;
      await masterExch.approveBuilderFee({
        maxFeeRate: pctRate,
        builder: BUILDER_ADDRESS,
      });
      builderApproved = true;
    } catch {
      // Agent is already approved and saved; don't block 1-Tap trading if user skips 2nd mobile prompt
      builderApproved = false;
    }
  }
  return { agentAddress: agentAcc.address, builderApproved };
}

export async function transferSpotToPerp(
  provider: Eip1193Provider | null,
  walletClient: WalletClient,
  amountUsd: number
): Promise<void> {
  if (amountUsd <= 0) throw new Error("Amount must be positive");
  await ensureArbitrumChain(provider);
  const exch = new ExchangeClient({ transport, wallet: walletClient as any });
  await exch.usdClassTransfer({
    amount: amountUsd.toFixed(2),
    toPerp: true,
  });
}

export async function bindSnapPerpReferrer(
  provider: Eip1193Provider | null,
  walletClient: WalletClient,
  code = DEFAULT_REFERRAL_CODE
): Promise<void> {
  await ensureArbitrumChain(provider);
  const exch = new ExchangeClient({ transport, wallet: walletClient as any });
  await exch.setReferrer({ code: code.trim().toUpperCase() });
}

export async function withdrawUsdcFromHyperliquid(
  provider: Eip1193Provider | null,
  walletClient: WalletClient,
  destination: Address,
  amountUsd: number
): Promise<void> {
  if (amountUsd < 2) throw new Error("Minimum Hyperliquid withdrawal is $2 USDC.");
  await ensureArbitrumChain(provider);
  const exch = new ExchangeClient({ transport, wallet: walletClient as any });
  await exch.withdraw3({
    destination,
    amount: amountUsd.toFixed(2),
  });
}

export interface LiveHlFill {
  coin: string;
  dir: string;
  px: number;
  sz: number;
  closedPnl: number;
  fee: number;
  builderFee: number;
  time: number;
  hash: string;
}

export interface RealTradeSettlement {
  entryPx: number;
  exitPx: number;
  grossPnlUsd: number;
  feeUsd: number;
  netPnlUsd: number;
  closedAt: number;
}

/** Ultra-fast 2-second same-origin /api/mids covering ALL 18 assets (Crypto + XAU + XAG + NVDA/TSLA!) */
export async function fetchFastHlMids(): Promise<Record<string, number> | null> {
  try {
    const r = await fetch("/api/mids");
    if (r.ok) {
      const j = await r.json();
      if (j?.mids && Object.keys(j.mids).length > 0) return j.mids as Record<string, number>;
    }
  } catch {
    // fallback to direct HL allMids
  }
  const raw = await hlInfoRaw<Record<string, string>>({ type: "allMids" });
  if (!raw) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  return out;
}

export interface CompletedHlTrade {
  id: string;
  coin: string;
  side: "LONG" | "SHORT";
  size: number;
  exitPx: number;
  grossPnl: number;
  fee: number;
  netPnl: number;
  notionalUsd: number;
  time: number;
}

export interface LiveHlLifetimeStats {
  totalFills: number;
  closedTradesCount: number;
  winsCount: number;
  winRatePct: number;
  lifetimeGrossPnl: number;
  lifetimeFees: number;
  lifetimeNetPnl: number;
  lifetimeVolumeUsd: number;
  bestTrade: CompletedHlTrade | null;
  completedTrades: CompletedHlTrade[];
  rawFills: LiveHlFill[];
}

function normalizeHlCoinName(rawCoin: string): string {
  const c = String(rawCoin || "").replace(/^xyz:/, "");
  if (c === "GOLD") return "XAU";
  if (c === "SILVER") return "XAG";
  return c;
}

/** Fetch ALL-TIME verified Hyperliquid L1 fills & compute exact Lifetime PnL, Win Rate, Best Scalp & Fees! */
export async function fetchRealHlLifetimeStats(address: Address): Promise<LiveHlLifetimeStats> {
  const raw = await hlInfoRaw<any[]>({ type: "userFills", user: address });
  const list = Array.isArray(raw) ? raw : [];
  const rawFills: LiveHlFill[] = list.map((f) => ({
    coin: normalizeHlCoinName(f.coin),
    dir: String(f.dir || ""),
    px: Number(f.px || 0),
    sz: Number(f.sz || 0),
    closedPnl: Number(f.closedPnl || 0),
    fee: Number(f.fee || 0),
    builderFee: Number(f.builderFee || 0),
    time: Number(f.time || 0),
    hash: String(f.hash || ""),
  }));

  let lifetimeGrossPnl = 0;
  let lifetimeFees = 0;
  let lifetimeVolumeUsd = 0;

  // Group closing fills that occurred within 2s on the same coin into clean round-trip Completed Trades
  const grouped = new Map<string, CompletedHlTrade>();
  for (const f of rawFills) {
    lifetimeGrossPnl += f.closedPnl;
    lifetimeFees += f.fee + f.builderFee;
    lifetimeVolumeUsd += f.px * f.sz;

    if (f.dir.startsWith("Close") || Math.abs(f.closedPnl) > 0) {
      const bucket = Math.floor(f.time / 2500);
      const key = `${f.coin}-${f.dir}-${bucket}`;
      const prev = grouped.get(key);
      const side: "LONG" | "SHORT" = f.dir.includes("Short") ? "SHORT" : "LONG";
      if (prev) {
        const totSz = prev.size + f.sz;
        prev.exitPx = totSz > 0 ? (prev.exitPx * prev.size + f.px * f.sz) / totSz : f.px;
        prev.size = Number(totSz.toPrecision(5));
        prev.grossPnl = Number((prev.grossPnl + f.closedPnl).toFixed(4));
        prev.fee = Number((prev.fee + f.fee + f.builderFee).toFixed(4));
        prev.netPnl = Number((prev.grossPnl - prev.fee).toFixed(4));
        prev.notionalUsd = Number((prev.notionalUsd + f.px * f.sz).toFixed(2));
      } else {
        const fee = Number((f.fee + f.builderFee).toFixed(4));
        const gross = Number(f.closedPnl.toFixed(4));
        grouped.set(key, {
          id: `${f.coin}-${f.time}`,
          coin: f.coin === "GOLD" ? "XAU" : f.coin === "SILVER" ? "XAG" : f.coin,
          side,
          size: f.sz,
          exitPx: f.px,
          grossPnl: gross,
          fee,
          netPnl: Number((gross - fee).toFixed(4)),
          notionalUsd: Number((f.px * f.sz).toFixed(2)),
          time: f.time,
        });
      }
    }
  }

  const completedTrades = Array.from(grouped.values()).sort((a, b) => b.time - a.time);
  const winsCount = completedTrades.filter((t) => t.grossPnl > 0).length;
  const bestTrade = completedTrades.reduce<CompletedHlTrade | null>(
    (best, cur) => (!best || cur.grossPnl > best.grossPnl ? cur : best),
    null
  );

  return {
    totalFills: rawFills.length,
    closedTradesCount: completedTrades.length,
    winsCount,
    winRatePct: completedTrades.length ? Math.round((winsCount / completedTrades.length) * 100) : 0,
    lifetimeGrossPnl: Number(lifetimeGrossPnl.toFixed(4)),
    lifetimeFees: Number(lifetimeFees.toFixed(4)),
    lifetimeNetPnl: Number((lifetimeGrossPnl - lifetimeFees).toFixed(4)),
    lifetimeVolumeUsd: Number(lifetimeVolumeUsd.toFixed(2)),
    bestTrade,
    completedTrades: completedTrades.slice(0, 60),
    rawFills: rawFills.slice(0, 60),
  };
}

/** Fetch user's real verified Hyperliquid L1 fills (matches Hyperdash / app.hyperliquid.xyz 100%) */
export async function fetchRealHlFills(address: Address, limit = 40): Promise<LiveHlFill[]> {
  const stats = await fetchRealHlLifetimeStats(address);
  return stats.rawFills.slice(0, limit);
}

/**
 * Fetches exact on-chain Hyperliquid L1 settlement for a closed scalp via userFillsByTime:
 * Returns exact weighted Entry Fill Px, Exit Fill Px, Gross Realized PnL, Total Fees, and Net PnL!
 */
export async function fetchRealTradeSettlement(
  address: Address,
  coin: string,
  openedAtMs: number,
  fallbackEntry: number,
  fallbackExit: number
): Promise<RealTradeSettlement> {
  const startTime = Math.max(0, openedAtMs - 15_000);
  let fills: any[] = [];
  // Retry briefly so Hyperliquid's fill indexer has committed the just-closed IOC fill
  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = await hlInfoRaw<any[]>({ type: "userFillsByTime", user: address, startTime });
    fills = (Array.isArray(raw) ? raw : []).filter((f) => normalizeHlCoinName(f.coin) === coin);
    const hasClosing = fills.some((f) => Math.abs(Number(f.closedPnl || 0)) > 0 || String(f.dir || "").startsWith("Close"));
    if (hasClosing) break;
    await new Promise((r) => setTimeout(r, 550));
  }

  let openNotional = 0;
  let openSz = 0;
  let closeNotional = 0;
  let closeSz = 0;
  let grossPnl = 0;
  let totalFees = 0;
  let lastCloseTs = Date.now();

  for (const f of fills) {
    const px = Number(f.px || 0);
    const sz = Number(f.sz || 0);
    const dir = String(f.dir || "");
    const cPnl = Number(f.closedPnl || 0);
    const fee = Number(f.fee || 0) + Number(f.builderFee || 0);
    totalFees += fee;
    if (dir.startsWith("Close") || Math.abs(cPnl) > 0) {
      closeNotional += px * sz;
      closeSz += sz;
      grossPnl += cPnl;
      if (Number(f.time || 0) > lastCloseTs) lastCloseTs = Number(f.time);
    } else if (dir.startsWith("Open")) {
      openNotional += px * sz;
      openSz += sz;
    }
  }

  const entryPx = openSz > 0 ? Number((openNotional / openSz).toPrecision(6)) : fallbackEntry;
  const exitPx = closeSz > 0 ? Number((closeNotional / closeSz).toPrecision(6)) : fallbackExit;
  const grossPnlUsd = Number(grossPnl.toFixed(4));
  const feeUsd = Number(totalFees.toFixed(4));
  const netPnlUsd = Number((grossPnl - totalFees).toFixed(4));

  return { entryPx, exitPx, grossPnlUsd, feeUsd, netPnlUsd, closedAt: lastCloseTs };
}

export async function executeRealHlScalp(
  walletClient: WalletClient,
  masterAddr: Address,
  plan: ComputedScalpPlan,
  attachBuilderFee: boolean
): Promise<{ avgPx: number; filledSz: number; statusText: string }> {
  const signer = getTradingSigner(masterAddr, walletClient);
  const exch = new ExchangeClient({ transport, wallet: signer });
  const isLong = plan.market.side === "LONG";
  const pxDec = plan.market.pxDecimals;

  const preferCross = !plan.market.hlOnlyIsolated;
  try {
    await exch.updateLeverage({
      asset: plan.market.hlAssetIndex,
      isCross: preferCross,
      leverage: plan.leverage,
    });
  } catch {
    // Fallback to isolated margin for HIP-3 assets that enforce noCross
    await exch.updateLeverage({
      asset: plan.market.hlAssetIndex,
      isCross: false,
      leverage: plan.leverage,
    });
  }

  const entryLimitPx = formatHlPrice(isLong ? plan.entryPx * 1.006 : plan.entryPx * 0.994, pxDec);
  const slTrigPx = formatHlPrice(plan.slPx, pxDec);
  const slLimitPx = formatHlPrice(isLong ? plan.slPx * 0.992 : plan.slPx * 1.008, pxDec);
  const tpTrigPx = formatHlPrice(plan.tpPx, pxDec);
  const tpLimitPx = formatHlPrice(isLong ? plan.tpPx * 0.995 : plan.tpPx * 1.005, pxDec);
  const factor = 10 ** Math.max(0, plan.market.szDecimals);
  const halfSz = plan.useSplitExecution ? Math.max(1 / factor, Math.floor((plan.size / 2) * factor) / factor) : plan.size;
  const remSz = plan.useSplitExecution ? Number((plan.size - halfSz).toFixed(Math.max(0, plan.market.szDecimals))) : 0;
  const iocSizeStr = String(halfSz);
  const fullSizeStr = String(plan.size);

  const builderParam =
    attachBuilderFee && BUILDER_ADDRESS !== ZERO_ADDR
      ? { b: BUILDER_ADDRESS, f: BUILDER_FEE_BPS * 10 }
      : undefined;

  const res = await exch.order({
    orders: [
      {
        a: plan.market.hlAssetIndex,
        b: isLong,
        p: entryLimitPx,
        s: iocSizeStr,
        r: false,
        t: { limit: { tif: "Ioc" } },
      },
      {
        a: plan.market.hlAssetIndex,
        b: !isLong,
        p: slLimitPx,
        s: fullSizeStr,
        r: true,
        t: { trigger: { isMarket: true, triggerPx: slTrigPx, tpsl: "sl" } },
      },
      {
        a: plan.market.hlAssetIndex,
        b: !isLong,
        p: tpLimitPx,
        s: fullSizeStr,
        r: true,
        t: { trigger: { isMarket: true, triggerPx: tpTrigPx, tpsl: "tp" } },
      },
    ],
    grouping: "normalTpsl",
    ...(builderParam ? { builder: builderParam } : {}),
  });

  const st0: any = res?.response?.data?.statuses?.[0];
  if (st0?.error) {
    throw new Error(String(st0.error));
  }

  // Whale Book-Depth Impact Guard: rest remaining 50% as passive GTC limit inside the book wall!
  if (plan.useSplitExecution && remSz > 0 && plan.splitLimitPx > 0) {
    try {
      await exch.order({
        orders: [
          {
            a: plan.market.hlAssetIndex,
            b: isLong,
            p: formatHlPrice(plan.splitLimitPx, pxDec),
            s: String(remSz),
            r: false,
            t: { limit: { tif: "Gtc" } },
          },
        ],
        grouping: "na",
        ...(builderParam ? { builder: builderParam } : {}),
      });
    } catch {
      // non-fatal if secondary limit rejected
    }
  }

  const avgPx = Number(st0?.filled?.avgPx || plan.entryPx);
  const filledSz = Number(st0?.filled?.totalSz || halfSz);
  return { avgPx, filledSz, statusText: JSON.stringify(st0 || "submitted") };
}

export async function closeRealHlPosition(
  walletClient: WalletClient,
  masterAddr: Address,
  pos: LiveHlPosition,
  pxDecimals: number
): Promise<{ avgExitPx: number }> {
  const signer = getTradingSigner(masterAddr, walletClient);
  const exch = new ExchangeClient({ transport, wallet: signer });
  const isLong = pos.side === "LONG";
  const closePx = formatHlPrice(isLong ? pos.markPx * 0.992 : pos.markPx * 1.008, pxDecimals);
  const res = await exch.order({
    orders: [
      {
        a: pos.assetIndex,
        b: !isLong,
        p: closePx,
        s: String(pos.size),
        r: true,
        t: { limit: { tif: "Ioc" } },
      },
    ],
    grouping: "na",
  });

  // Cancel any leftover resting reduce-only SL/TP triggers for this coin so zero orphan orders remain!
  try {
    const open = await hlInfoRaw<any[]>({
      type: "frontendOpenOrders",
      user: masterAddr,
      ...(pos.assetIndex >= 100000 ? { dex: "xyz" } : {}),
    });
    const leftovers = (Array.isArray(open) ? open : []).filter(
      (o: any) => normalizeHlCoinName(o.coin) === pos.coin && o.reduceOnly
    );
    if (leftovers.length) {
      await exch.cancel({
        cancels: leftovers.map((o: any) => ({ a: pos.assetIndex, o: Number(o.oid) })),
      });
    }
  } catch {
    // non-fatal
  }

  const st0: any = res?.response?.data?.statuses?.[0];
  if (st0?.error) throw new Error(String(st0.error));
  const avgExitPx = Number(st0?.filled?.avgPx || pos.markPx);
  return { avgExitPx };
}

export async function ratchetRealStopToBreakeven(
  walletClient: WalletClient,
  address: Address,
  pos: LiveHlPosition,
  pxDecimals: number
): Promise<void> {
  const signer = getTradingSigner(address, walletClient);
  const exch = new ExchangeClient({ transport, wallet: signer });
  const isLong = pos.side === "LONG";
  const open = await hlInfoRaw<any[]>({
    type: "frontendOpenOrders",
    user: address,
    ...(pos.assetIndex >= 100000 ? { dex: "xyz" } : {}),
  });
  const oldSls = (Array.isArray(open) ? open : []).filter(
    (o: any) =>
      normalizeHlCoinName(o.coin) === pos.coin &&
      o.reduceOnly &&
      String(o.orderType || "").toLowerCase().includes("stop")
  );
  const bePx = isLong ? pos.entryPx * 1.0008 : pos.entryPx * 0.9992;
  const trigStr = formatHlPrice(bePx, pxDecimals);
  const slipStr = formatHlPrice(isLong ? bePx * 0.993 : bePx * 1.007, pxDecimals);
  await exch.order({
    orders: [
      {
        a: pos.assetIndex,
        b: !isLong,
        p: slipStr,
        s: String(pos.size),
        r: true,
        t: { trigger: { isMarket: true, triggerPx: trigStr, tpsl: "sl" } },
      },
    ],
    grouping: "na",
  });
  if (oldSls.length) {
    await exch.cancel({ cancels: oldSls.map((o: any) => ({ a: pos.assetIndex, o: Number(o.oid) })) });
  }
}
