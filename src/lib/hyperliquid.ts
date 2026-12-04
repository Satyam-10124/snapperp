import { ExchangeClient, HttpTransport, InfoClient } from "@nktkas/hyperliquid";
import { createWalletClient, custom, type Address, type WalletClient } from "viem";
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { arbitrum } from "viem/chains";
import { formatHlPrice, type ComputedScalpPlan } from "./wall-scanner";

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";
const SESSION_AGENT_STORAGE = "snapperp_hl_session_agent_v1";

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
  accountValue: number;
  withdrawable: number;
  marginUsed: number;
  totalUpnl: number;
  builderApproved: boolean;
  approvedFeeRate: number;
  oneTapEnabled: boolean;
  positions: LiveHlPosition[];
  openOrdersCount: number;
}

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, cb: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
    };
  }
}

const transport = new HttpTransport();
export const hlInfo = new InfoClient({ transport });

function getStoredSessionAgent(masterAddr: Address): PrivateKeyAccount | null {
  try {
    const raw = sessionStorage.getItem(`${SESSION_AGENT_STORAGE}_${masterAddr.toLowerCase()}`);
    if (raw && /^0x[a-fA-F0-9]{64}$/.test(raw)) {
      return privateKeyToAccount(raw as `0x${string}`);
    }
  } catch {
    // ignore
  }
  return null;
}

function saveSessionAgent(masterAddr: Address, pk: `0x${string}`): PrivateKeyAccount {
  sessionStorage.setItem(`${SESSION_AGENT_STORAGE}_${masterAddr.toLowerCase()}`, pk);
  return privateKeyToAccount(pk);
}

export function clearSessionAgent(masterAddr: Address): void {
  try {
    sessionStorage.removeItem(`${SESSION_AGENT_STORAGE}_${masterAddr.toLowerCase()}`);
  } catch {
    // ignore
  }
}

function getTradingSigner(masterAddr: Address, walletClient: WalletClient): any {
  // Prefer browser-local approved 1-Tap session agent so scalps execute with ZERO MetaMask popups!
  const sessionAcc = getStoredSessionAgent(masterAddr);
  return sessionAcc || walletClient;
}

export async function connectEvmWallet(): Promise<{ address: Address; walletClient: WalletClient }> {
  if (!window.ethereum) {
    throw new Error("No EVM wallet detected. Install MetaMask, Rabby, or Phantom to trade real USDC.");
  }
  const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts?.length) throw new Error("Wallet connection rejected.");
  const address = accounts[0] as Address;
  const walletClient = createWalletClient({
    account: address,
    chain: arbitrum,
    transport: custom(window.ethereum),
  });
  return { address, walletClient };
}

export async function fetchRealHlAccount(
  address: Address,
  mids: Record<string, number>,
  assetIndexMap: Record<string, number>
): Promise<LiveHlAccountState> {
  const [state, openOrders, maxFee] = await Promise.all([
    hlInfo.clearinghouseState({ user: address }),
    hlInfo.openOrders({ user: address }),
    BUILDER_ADDRESS !== ZERO_ADDR
      ? hlInfo.maxBuilderFee({ user: address, builder: BUILDER_ADDRESS }).catch(() => 0)
      : Promise.resolve(0),
  ]);

  const positions: LiveHlPosition[] = [];
  let totalUpnl = 0;

  for (const ap of state.assetPositions || []) {
    const p = ap.position;
    const szi = Number(p.szi || 0);
    if (szi === 0) continue;
    const entryPx = Number(p.entryPx || 0);
    const markPx = mids[p.coin] || entryPx;
    const uPnL = Number(p.unrealizedPnl || 0);
    totalUpnl += uPnL;
    positions.push({
      coin: p.coin,
      assetIndex: assetIndexMap[p.coin] ?? 0,
      side: szi > 0 ? "LONG" : "SHORT",
      size: Math.abs(szi),
      entryPx,
      markPx,
      uPnL,
      leverage: Number(p.leverage?.value || 1),
      liqPx: p.liquidationPx ? Number(p.liquidationPx) : null,
    });
  }

  const approvedFeeRate = Number(maxFee || 0);
  return {
    address,
    accountValue: Number(state.marginSummary?.accountValue || 0),
    withdrawable: Number(state.withdrawable || 0),
    marginUsed: Number(state.marginSummary?.totalMarginUsed || 0),
    totalUpnl: Number(totalUpnl.toFixed(2)),
    builderApproved: BUILDER_ADDRESS === ZERO_ADDR || approvedFeeRate >= BUILDER_FEE_BPS * 10,
    approvedFeeRate,
    oneTapEnabled: Boolean(getStoredSessionAgent(address)),
    positions,
    openOrdersCount: (openOrders || []).length,
  };
}

/**
 * Enables true 1-Tap Zero-Popup Scalping on Hyperliquid L1:
 * 1) Generates an ephemeral session key strictly inside the user's own browser sessionStorage
 * 2) Approves that agent key on-chain (trading ONLY — cannot withdraw funds!)
 * 3) Approves SnapPerp's 3 bps Builder Code if not yet approved
 */
export async function enableOneTapTrading(
  walletClient: WalletClient,
  masterAddr: Address,
  needsBuilderApproval: boolean
): Promise<Address> {
  const masterExch = new ExchangeClient({ transport, wallet: walletClient as any });
  const pk = generatePrivateKey();
  const agentAcc = privateKeyToAccount(pk);

  await masterExch.approveAgent({
    agentAddress: agentAcc.address,
    agentName: "SnapPerp1Tap",
  });
  saveSessionAgent(masterAddr, pk);

  if (needsBuilderApproval && BUILDER_ADDRESS !== ZERO_ADDR) {
    const pctRate = `${(BUILDER_FEE_BPS / 100).toFixed(2)}%`;
    await masterExch.approveBuilderFee({
      maxFeeRate: pctRate,
      builder: BUILDER_ADDRESS,
    });
  }
  return agentAcc.address;
}

export async function approveSnapPerpBuilder(walletClient: WalletClient): Promise<void> {
  if (BUILDER_ADDRESS === ZERO_ADDR) {
    throw new Error("Configure VITE_BUILDER_ADDRESS in .env to collect Builder Fees.");
  }
  const exch = new ExchangeClient({ transport, wallet: walletClient as any });
  const pctRate = `${(BUILDER_FEE_BPS / 100).toFixed(2)}%`;
  await exch.approveBuilderFee({
    maxFeeRate: pctRate,
    builder: BUILDER_ADDRESS,
  });
}

export async function bindSnapPerpReferrer(walletClient: WalletClient, code = DEFAULT_REFERRAL_CODE): Promise<void> {
  const exch = new ExchangeClient({ transport, wallet: walletClient as any });
  await exch.setReferrer({ code: code.trim().toUpperCase() });
}

/**
 * Direct non-custodial Hyperliquid L1 withdrawal back to the user's own Arbitrum wallet.
 */
export async function withdrawUsdcFromHyperliquid(
  walletClient: WalletClient,
  destination: Address,
  amountUsd: number
): Promise<void> {
  if (amountUsd < 2) throw new Error("Minimum Hyperliquid withdrawal is $2 USDC.");
  const exch = new ExchangeClient({ transport, wallet: walletClient as any });
  await exch.withdraw3({
    destination,
    amount: amountUsd.toFixed(2),
  });
}

export async function executeRealHlScalp(
  walletClient: WalletClient,
  masterAddr: Address,
  plan: ComputedScalpPlan,
  attachBuilderFee: boolean
): Promise<string> {
  const signer = getTradingSigner(masterAddr, walletClient);
  const exch = new ExchangeClient({ transport, wallet: signer });
  const isLong = plan.market.side === "LONG";
  const pxDec = plan.market.pxDecimals;

  await exch.updateLeverage({
    asset: plan.market.hlAssetIndex,
    isCross: true,
    leverage: plan.leverage,
  });

  const entryLimitPx = formatHlPrice(isLong ? plan.entryPx * 1.006 : plan.entryPx * 0.994, pxDec);
  const slTrigPx = formatHlPrice(plan.slPx, pxDec);
  const slLimitPx = formatHlPrice(isLong ? plan.slPx * 0.992 : plan.slPx * 1.008, pxDec);
  const tpTrigPx = formatHlPrice(plan.tpPx, pxDec);
  const tpLimitPx = formatHlPrice(isLong ? plan.tpPx * 0.995 : plan.tpPx * 1.005, pxDec);
  const sizeStr = String(plan.size);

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
        s: sizeStr,
        r: false,
        t: { limit: { tif: "Ioc" } },
      },
      {
        a: plan.market.hlAssetIndex,
        b: !isLong,
        p: slLimitPx,
        s: sizeStr,
        r: true,
        t: { trigger: { isMarket: true, triggerPx: slTrigPx, tpsl: "sl" } },
      },
      {
        a: plan.market.hlAssetIndex,
        b: !isLong,
        p: tpLimitPx,
        s: sizeStr,
        r: true,
        t: { trigger: { isMarket: true, triggerPx: tpTrigPx, tpsl: "tp" } },
      },
    ],
    grouping: "normalTpsl",
    ...(builderParam ? { builder: builderParam } : {}),
  });

  return JSON.stringify(res?.response?.data?.statuses?.[0] || "submitted");
}

export async function closeRealHlPosition(
  walletClient: WalletClient,
  masterAddr: Address,
  pos: LiveHlPosition,
  pxDecimals: number
): Promise<void> {
  const signer = getTradingSigner(masterAddr, walletClient);
  const exch = new ExchangeClient({ transport, wallet: signer });
  const isLong = pos.side === "LONG";
  const closePx = formatHlPrice(isLong ? pos.markPx * 0.992 : pos.markPx * 1.008, pxDecimals);
  await exch.order({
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
  const open = await hlInfo.frontendOpenOrders({ user: address });
  const oldSls = (open || []).filter(
    (o: any) => o.coin === pos.coin && o.reduceOnly && String(o.orderType || "").toLowerCase().includes("stop")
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
