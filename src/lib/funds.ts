import { createPublicClient, encodeFunctionData, formatUnits, http, parseUnits, type Address, type WalletClient } from "viem";
import { arbitrum, base } from "viem/chains";
import type { Eip1193Provider } from "./wallet";

// Official non-custodial protocol contracts (users deposit strictly into their own accounts)
export const ARB_USDC: Address = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
export const BASE_USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const HL_BRIDGE2_ARB: Address = "0x2Df1c51E09aECF9cacB7bc98cB1742757f163dF7";

const ERC20_ABI = [
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "transfer",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

const arbClient = createPublicClient({ chain: arbitrum, transport: http("https://arb1.arbitrum.io/rpc") });
const baseClient = createPublicClient({ chain: base, transport: http("https://base-rpc.publicnode.com") });

export interface UserChainBalances {
  arbUsdc: number;
  baseUsdc: number;
  lighterFound: boolean;
  lighterCollateral: number;
  lighterAvailable: number;
  lighterPositionsCount: number;
}

export async function fetchUserChainBalances(address: Address): Promise<UserChainBalances> {
  const [arbRaw, baseRaw, ltRes] = await Promise.all([
    arbClient
      .readContract({ address: ARB_USDC, abi: ERC20_ABI, functionName: "balanceOf", args: [address] })
      .catch(() => 0n),
    baseClient
      .readContract({ address: BASE_USDC, abi: ERC20_ABI, functionName: "balanceOf", args: [address] })
      .catch(() => 0n),
    fetch(`/api/lighter-account?address=${address}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  return {
    arbUsdc: Number(formatUnits(arbRaw, 6)),
    baseUsdc: Number(formatUnits(baseRaw, 6)),
    lighterFound: Boolean(ltRes?.found),
    lighterCollateral: Number(ltRes?.collateral || 0),
    lighterAvailable: Number(ltRes?.available || 0),
    lighterPositionsCount: Array.isArray(ltRes?.positions) ? ltRes.positions.length : 0,
  };
}

async function ensureChain(provider: Eip1193Provider, chainIdHex: string): Promise<void> {
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: chainIdHex }],
    });
  } catch (err: any) {
    // 4902 = chain not added yet on mobile wallet -> add Base or Arbitrum cleanly
    if (err?.code === 4902) {
      const chainParams =
        chainIdHex === "0x2105"
          ? {
              chainId: "0x2105",
              chainName: "Base",
              nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
              rpcUrls: ["https://mainnet.base.org"],
              blockExplorerUrls: ["https://basescan.org"],
            }
          : {
              chainId: "0xa4b1",
              chainName: "Arbitrum One",
              nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
              rpcUrls: ["https://arb1.arbitrum.io/rpc"],
              blockExplorerUrls: ["https://arbiscan.io"],
            };
      await provider.request({ method: "wallet_addEthereumChain", params: [chainParams] });
      return;
    }
    throw err;
  }
}

/**
 * Direct non-custodial USDC deposit from user's own Arbitrum wallet into official Hyperliquid Bridge2.
 * Works via BOTH Injected browser wallets AND WalletConnect v2 on smartphones!
 */
export async function depositUsdcToHyperliquid(
  provider: Eip1193Provider,
  walletClient: WalletClient,
  userAddress: Address,
  amountUsd: number
): Promise<string> {
  if (amountUsd < 5) throw new Error("Hyperliquid Bridge2 minimum deposit is $5 USDC.");
  await ensureChain(provider, "0xa4b1");
  const amount = parseUnits(amountUsd.toFixed(6), 6);
  const data = encodeFunctionData({
    abi: ERC20_ABI,
    functionName: "transfer",
    args: [HL_BRIDGE2_ARB, amount],
  });
  const hash = await walletClient.sendTransaction({
    account: userAddress,
    chain: arbitrum,
    to: ARB_USDC,
    data,
  });
  return hash;
}

/**
 * Real Relay Bridge deposit into user's own Lighter L2 or Hyperliquid account.
 * Uses active EIP-1193 provider so it works seamlessly on BOTH smartphones (WalletConnect) & desktops!
 */
export async function depositUsdcToLighterViaRelay(
  provider: Eip1193Provider,
  userAddress: Address,
  originChain: "base" | "arbitrum",
  amountUsd: number,
  destination: "lighter" | "hyperliquid" = "lighter"
): Promise<{ txHash: string; feeUsd: string; isNewAccount?: boolean }> {
  if (amountUsd < 2) throw new Error("Minimum bridge deposit is $2 USDC.");
  const originChainId = originChain === "base" ? 8453 : 42161;
  const chainHex = originChain === "base" ? "0x2105" : "0xa4b1";
  await ensureChain(provider, chainHex);

  const quoteRes = await fetch("/api/relay-quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: userAddress, originChainId, amountUsd, destination }),
  });
  const quote = await quoteRes.json();
  if (!quoteRes.ok || !quote?.steps?.length) {
    throw new Error(quote?.error || quote?.message || "Relay quote unavailable right now.");
  }

  const feeUsd = quote?.fees?.relayer?.amountUsd || quote?.fees?.gas?.amountUsd || "0.03";
  let lastHash = "";

  for (const step of quote.steps) {
    for (const item of step.items || []) {
      const tx = item?.data;
      if (!tx?.to) continue;
      lastHash = (await provider.request({
        method: "eth_sendTransaction",
        params: [
          {
            from: userAddress,
            to: tx.to,
            data: tx.data || "0x",
            value: tx.value ? `0x${BigInt(tx.value).toString(16)}` : "0x0",
          },
        ],
      })) as string;
    }
  }
  if (!lastHash) throw new Error("No executable bridge step returned — try Official Lighter Bridge.");
  return { txHash: lastHash, feeUsd: String(feeUsd), isNewAccount: Boolean(quote?.isNewAccount) };
}
