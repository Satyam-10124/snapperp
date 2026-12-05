import { createPublicClient, encodeFunctionData, formatUnits, http, parseUnits, type Address, type WalletClient } from "viem";
import { arbitrum, base } from "viem/chains";
import type { Eip1193Provider } from "./wallet";
import { fetchLiveLighterAccount } from "./lighter";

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
  const [arbRaw, baseRaw, ltAcc] = await Promise.all([
    arbClient
      .readContract({ address: ARB_USDC, abi: ERC20_ABI, functionName: "balanceOf", args: [address] })
      .catch(() => 0n),
    baseClient
      .readContract({ address: BASE_USDC, abi: ERC20_ABI, functionName: "balanceOf", args: [address] })
      .catch(() => 0n),
    fetchLiveLighterAccount(address).catch(() => null),
  ]);

  return {
    arbUsdc: Number(formatUnits(arbRaw, 6)),
    baseUsdc: Number(formatUnits(baseRaw, 6)),
    lighterFound: Boolean(ltAcc?.found),
    lighterCollateral: Number(ltAcc?.collateral || 0),
    lighterAvailable: Number(ltAcc?.available || 0),
    lighterPositionsCount: Array.isArray(ltAcc?.positions) ? ltAcc.positions.length : 0,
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

function normalizeEcdsaSig(sig: string): string {
  const s = String(sig || "").trim();
  if (s.length === 132 && s.startsWith("0x")) {
    const vHex = s.slice(130).toLowerCase();
    if (vHex === "00") return `${s.slice(0, 130)}1b`;
    if (vHex === "01") return `${s.slice(0, 130)}1c`;
  }
  return s;
}

/**
 * Ultra-Low-Fee Hyperliquid -> Base / Arbitrum USDC Withdrawal via Relay (~$0.02 total fee vs $1.00 native HL withdraw!).
 * Works on mobile & desktop wallets without needing Arbitrum ETH gas.
 */
export async function withdrawUsdcFromHlViaRelay(
  provider: Eip1193Provider | null,
  walletClient: WalletClient,
  userAddress: Address,
  amountUsd: number,
  destChain: "base" | "arbitrum" = "base"
): Promise<{ outAmountUsd: string; feeUsd: string; requestId: string }> {
  if (amountUsd < 1) throw new Error("Minimum Relay withdrawal is $1 USDC.");
  const destChainId = destChain === "base" ? 8453 : 42161;
  const quoteRes = await fetch("/api/relay-withdraw-quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: userAddress, source: "hyperliquid", destChainId, amountUsd }),
  });
  const quote = await quoteRes.json();
  if (!quoteRes.ok || !quote?.steps?.length) {
    throw new Error(quote?.error || quote?.message || "Hyperliquid Relay withdrawal quote unavailable.");
  }

  let requestId = "";
  for (const step of quote.steps) {
    if (step.requestId) requestId = String(step.requestId);
    for (const item of step.items || []) {
      const data = item?.data;
      if (!data) continue;

      if (step.kind === "signature" && data.sign) {
        const sign = data.sign;
        let signature: string;
        if (sign.signatureKind === "eip712" && sign.domain && sign.types && sign.value) {
          // Ensure wallet active chain matches domain.chainId (e.g. chainId 1 for RelayNonceMapping)
          if (provider && sign.domain.chainId) {
            const targetHex = `0x${Number(sign.domain.chainId).toString(16)}`;
            const curHex = String(await provider.request({ method: "eth_chainId" }).catch(() => "")).toLowerCase();
            if (curHex && curHex !== targetHex.toLowerCase()) {
              await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: targetHex }] }).catch(() => {});
            }
          }
          if (provider) {
            const payload = JSON.stringify({
              types: {
                EIP712Domain: Object.keys(sign.domain).map((k) => ({
                  name: k,
                  type: k === "chainId" ? "uint256" : k === "verifyingContract" ? "address" : "string",
                })),
                ...sign.types,
              },
              domain: sign.domain,
              primaryType: sign.primaryType,
              message: sign.value,
            });
            signature = (await provider.request({
              method: "eth_signTypedData_v4",
              params: [userAddress, payload],
            })) as string;
          } else {
            signature = await walletClient.signTypedData({
              account: userAddress,
              domain: sign.domain,
              types: sign.types,
              primaryType: sign.primaryType,
              message: sign.value,
            });
          }
        } else {
          signature = await walletClient.signMessage({
            account: userAddress,
            message: String(sign.message || ""),
          });
        }
        signature = normalizeEcdsaSig(signature);
        if (data.post?.endpoint) {
          const postUrl = data.post.endpoint.startsWith("http")
            ? data.post.endpoint
            : `https://api.relay.link${data.post.endpoint}`;
          const postRes = await fetch(postUrl, {
            method: data.post.method || "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...(data.post.body || {}), signature }),
          });
          if (!postRes.ok) {
            const pj = await postRes.json().catch(() => ({}));
            throw new Error(pj?.message || "Relay authorization step failed.");
          }
        }
      } else if (data.action && data.eip712Types && data.eip712PrimaryType) {
        // Relay wraps Hyperliquid sendAsset fields inside data.action.parameters -> flatten to official HL SendAsset schema!
        const rawAction = data.action;
        const flatParams =
          rawAction.parameters && typeof rawAction.parameters === "object"
            ? { ...rawAction.parameters }
            : { ...rawAction };
        const actionType = String(rawAction.type || "sendAsset");

        const activeChainHexRaw = provider
          ? String(await provider.request({ method: "eth_chainId" }).catch(() => "0x1"))
          : "0xa4b1";
        const activeChainId = parseInt(activeChainHexRaw, 16) || 1;
        const chainHex = `0x${activeChainId.toString(16)}`;

        const hlAction = {
          type: actionType,
          signatureChainId: chainHex,
          ...flatParams,
        };
        const domain = {
          name: "HyperliquidSignTransaction",
          version: "1",
          chainId: activeChainId,
          verifyingContract: "0x0000000000000000000000000000000000000000" as Address,
        };
        let rawSig: string;
        if (provider) {
          const payload = JSON.stringify({
            types: {
              EIP712Domain: [
                { name: "name", type: "string" },
                { name: "version", type: "string" },
                { name: "chainId", type: "uint256" },
                { name: "verifyingContract", type: "address" },
              ],
              ...data.eip712Types,
            },
            domain,
            primaryType: data.eip712PrimaryType,
            message: flatParams,
          });
          rawSig = (await provider.request({
            method: "eth_signTypedData_v4",
            params: [userAddress, payload],
          })) as string;
        } else {
          rawSig = await walletClient.signTypedData({
            account: userAddress,
            domain,
            types: data.eip712Types,
            primaryType: data.eip712PrimaryType,
            message: flatParams,
          });
        }
        const sig = normalizeEcdsaSig(rawSig);
        const r = `0x${sig.slice(2, 66)}`;
        const s = `0x${sig.slice(66, 130)}`;
        const v = parseInt(sig.slice(130, 132), 16);
        const exRes = await fetch("https://api.hyperliquid.xyz/exchange", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: hlAction,
            nonce: Number(data.nonce ?? flatParams.nonce),
            signature: { r, s, v },
          }),
        });
        const exJson = await exRes.json().catch(() => ({}));
        if (!exRes.ok || exJson?.status === "err") {
          throw new Error(exJson?.response || "Hyperliquid Relay transfer rejected.");
        }
      }
    }
  }

  return {
    outAmountUsd: String(quote?.details?.currencyOut?.amountFormatted || amountUsd.toFixed(2)),
    feeUsd: String(quote?.fees?.relayer?.amountUsd || "0.02"),
    requestId,
  };
}

/**
 * 1-Tap Non-Custodial Lighter L2 -> Base / Arbitrum USDC Instant Withdrawal via Relay + Official SignTransfer.
 * Signs Lighter's official L1 message in user's wallet (zero L1 ETH gas needed, lands on Base/Arb in ~10s).
 */
export async function withdrawUsdcFromLighterViaRelay(
  provider: Eip1193Provider | null,
  walletClient: WalletClient,
  userAddress: Address,
  creds: { accountIndex: number; apiKeyIndex: number; apiPrivateKey: string },
  amountUsd: number,
  destChain: "base" | "arbitrum" = "base"
): Promise<{ txHash: string; outAmountUsd: string; relayerFeeUsd: string; lighterFeeUsd: string }> {
  if (amountUsd < 1) throw new Error("Minimum Lighter Relay withdrawal is $1 USDC.");
  const destChainId = destChain === "base" ? 8453 : 42161;
  const prepRes = await fetch("/api/lighter/prepare-withdraw", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      accountIndex: creds.accountIndex,
      apiKeyIndex: creds.apiKeyIndex,
      apiPrivateKey: creds.apiPrivateKey,
      recipient: userAddress,
      destChainId,
      amountUsd,
    }),
  });
  const prep = await prepRes.json();
  if (!prepRes.ok || !prep?.ok || !prep?.messageToSign) {
    throw new Error(prep?.error || "Could not prepare Lighter Relay withdrawal.");
  }

  let l1Sig: string;
  if (provider) {
    const hexMsg = `0x${Array.from(new TextEncoder().encode(String(prep.messageToSign)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")}`;
    try {
      l1Sig = (await provider.request({ method: "personal_sign", params: [hexMsg, userAddress] })) as string;
    } catch {
      l1Sig = await walletClient.signMessage({ account: userAddress, message: String(prep.messageToSign) });
    }
  } else {
    l1Sig = await walletClient.signMessage({ account: userAddress, message: String(prep.messageToSign) });
  }
  l1Sig = normalizeEcdsaSig(l1Sig);

  const commitRes = await fetch("/api/lighter/commit-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      txType: prep.txType,
      txInfo: prep.txInfo,
      l1Signature: l1Sig,
    }),
  });
  const commit = await commitRes.json();
  if (!commitRes.ok || !commit?.ok) {
    throw new Error(commit?.error || "Lighter withdrawal broadcast failed.");
  }

  return {
    txHash: String(commit.txHash || ""),
    outAmountUsd: String(prep.outAmountUsd || amountUsd.toFixed(2)),
    relayerFeeUsd: String(prep.relayerFeeUsd || "0.03"),
    lighterFeeUsd: String(prep.lighterFeeUsd ?? "0.00"),
  };
}
