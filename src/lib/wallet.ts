import { createWalletClient, custom, type Address, type WalletClient } from "viem";

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
  disconnect?: () => Promise<void>;
  session?: unknown;
}

export interface DiscoveredWallet {
  id: string;
  name: string;
  rdns: string;
  icon?: string;
  provider: Eip1193Provider;
}

export interface ConnectedWalletSession {
  address: Address;
  walletClient: WalletClient;
  provider: Eip1193Provider;
  connector: "eip6963" | "injected" | "walletconnect" | "privy";
  walletName: string;
  rdns?: string;
}

const SESSION_META_KEY = "snapperp_wallet_session_v2";
const APP_URL =
  (import.meta.env.VITE_APP_URL as string | undefined) ||
  (typeof window !== "undefined" ? window.location.origin : "https://snapperp.tech");

export const WC_PROJECT_ID =
  (import.meta.env.VITE_WC_PROJECT_ID as string | undefined) ||
  "3fcc6bba6f1de962d911bb5b5c3dba68";

let wcProviderSingleton: any = null;

const discoveredMap = new Map<string, DiscoveredWallet>();
let eip6963Initialized = false;

export function initWalletDiscovery(onUpdate?: (wallets: DiscoveredWallet[]) => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handler = (event: Event) => {
    const detail = (event as CustomEvent)?.detail;
    if (!detail?.info?.rdns || !detail?.provider) return;
    discoveredMap.set(detail.info.rdns, {
      id: detail.info.uuid || detail.info.rdns,
      name: detail.info.name || "Browser Wallet",
      rdns: detail.info.rdns,
      icon: detail.info.icon,
      provider: detail.provider as Eip1193Provider,
    });
    onUpdate?.(Array.from(discoveredMap.values()));
  };

  window.addEventListener("eip6963:announceProvider", handler);
  if (!eip6963Initialized) {
    eip6963Initialized = true;
  }
  window.dispatchEvent(new Event("eip6963:requestProvider"));

  return () => {
    window.removeEventListener("eip6963:announceProvider", handler);
  };
}

export function getDiscoveredWallets(): DiscoveredWallet[] {
  return Array.from(discoveredMap.values());
}

/**
 * Chain-agnostic viem WalletClient: NEVER hardcodes Arbitrum so mobile wallets on Base or
 * Ethereum Mainnet never throw ChainMismatchError when signing or bridging!
 */
export function buildWalletClient(address: Address, provider: Eip1193Provider): WalletClient {
  return createWalletClient({
    account: address,
    transport: custom(provider as any),
  });
}

function persistSessionMeta(meta: { connector: string; walletName: string; rdns?: string; address: string }) {
  try {
    localStorage.setItem(SESSION_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

export function clearPersistedWalletMeta(): void {
  try {
    localStorage.removeItem(SESSION_META_KEY);
  } catch {
    // ignore
  }
}

/** Clears stuck WalletConnect v2 pairings & cached session metadata cleanly on mobile/desktop. */
export function resetWalletCache(): void {
  clearPersistedWalletMeta();
  wcProviderSingleton = null;
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("wc@2:") || k.startsWith("W3M_") || k.startsWith("@w3m/"))) {
        keysToDelete.push(k);
      }
    }
    for (const k of keysToDelete) localStorage.removeItem(k);
  } catch {
    // ignore
  }
}

function readPersistedSessionMeta(): {
  connector: "eip6963" | "injected" | "walletconnect" | "privy";
  walletName: string;
  rdns?: string;
  address?: string;
} | null {
  try {
    const raw = localStorage.getItem(SESSION_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Connect via a specific EIP-6963 browser wallet or fallback window.ethereum (MetaMask/Rabby/Phantom/Trust mobile browser) */
export async function connectInjectedWallet(wallet?: DiscoveredWallet): Promise<ConnectedWalletSession> {
  const provider = wallet?.provider || (window.ethereum as Eip1193Provider | undefined);
  if (!provider) {
    throw new Error("No browser wallet detected. Use 1-Tap Email/Google Login or WalletConnect.");
  }

  let accounts: string[] = [];
  try {
    accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  } catch (err: any) {
    // Some mobile in-app browsers return eth_accounts even if eth_requestAccounts throws -32002 (pending)
    if (err?.code === -32002) {
      throw new Error("Wallet prompt is already open — check your wallet popup and approve.");
    }
    throw err;
  }
  if (!accounts?.length) throw new Error("Wallet connection cancelled.");

  const address = accounts[0] as Address;
  const connector = wallet ? "eip6963" : "injected";
  const walletName = wallet?.name || detectLegacyWalletName();

  persistSessionMeta({ connector, walletName, rdns: wallet?.rdns, address });
  return {
    address,
    walletClient: buildWalletClient(address, provider),
    provider,
    connector,
    walletName,
    rdns: wallet?.rdns,
  };
}

function detectLegacyWalletName(): string {
  const eth = window.ethereum as any;
  if (!eth) return "Wallet";
  if (eth.isRabby) return "Rabby";
  if (eth.isPhantom) return "Phantom";
  if (eth.isCoinbaseWallet) return "Coinbase Wallet";
  if (eth.isTrust || eth.isTrustWallet) return "Trust Wallet";
  if (eth.isMetaMask) return "MetaMask";
  return "Browser Wallet";
}

async function initFreshWalletConnectProvider(): Promise<any> {
  const mod = await import("@walletconnect/ethereum-provider");
  const EthereumProvider = mod.EthereumProvider || (mod as any).default;
  // Use optionalChains ONLY so EVERY mobile wallet (MetaMask, Rabby, Phantom, Trust, Rainbow, Coinbase)
  // connects in 1 tap regardless of whether Arbitrum is currently enabled in their app!
  const provider = await EthereumProvider.init({
    projectId: WC_PROJECT_ID,
    optionalChains: [1, 42161, 8453],
    optionalMethods: [
      "eth_sendTransaction",
      "personal_sign",
      "eth_signTypedData",
      "eth_signTypedData_v4",
      "wallet_switchEthereumChain",
      "wallet_addEthereumChain",
    ],
    showQrModal: true,
    qrModalOptions: {
      themeMode: "light",
      themeVariables: {
        "--wcm-accent-color": "#0B2F2A",
        "--wcm-background-color": "#F1ECFF",
        "--wcm-z-index": "9999",
      },
    },
    metadata: {
      name: "SnapPerp",
      description: "0%-Fee Perp Trading Desk on Lighter & Hyperliquid",
      url: APP_URL,
      icons: [`${APP_URL}/favicon.svg`],
    },
  });
  wcProviderSingleton = provider;
  return provider;
}

async function getOrInitWalletConnectProvider(): Promise<any> {
  if (wcProviderSingleton) return wcProviderSingleton;
  return initFreshWalletConnectProvider();
}

/** Connect via WalletConnect v2 with automatic stale-session recovery on mobile Safari/Chrome */
export async function connectWalletConnect(): Promise<ConnectedWalletSession> {
  // If previous singleton had no live session, rebuild cleanly so cancelled modals never wedge!
  if (wcProviderSingleton && !wcProviderSingleton.session) {
    wcProviderSingleton = null;
  }
  const wcProvider = await getOrInitWalletConnectProvider();
  try {
    const accounts = (await wcProvider.enable()) as string[];
    if (!accounts?.length) throw new Error("WalletConnect cancelled.");
    const address = accounts[0] as Address;
    persistSessionMeta({ connector: "walletconnect", walletName: "WalletConnect", address });
    return {
      address,
      walletClient: buildWalletClient(address, wcProvider),
      provider: wcProvider,
      connector: "walletconnect",
      walletName: "WalletConnect",
    };
  } catch (err: any) {
    // Cleanly reset wedged provider on cancel/expiry so next tap works immediately
    wcProviderSingleton = null;
    const msg = String(err?.message || "");
    if (/expired|topic|proposal/i.test(msg)) {
      resetWalletCache();
      throw new Error("WalletConnect pairing expired — tap WalletConnect again for a fresh link.");
    }
    throw err;
  }
}

/** Silently restores wallet session on reload OR auto-connects inside mobile wallet browsers */
export async function restoreWalletSession(): Promise<ConnectedWalletSession | null> {
  const meta = readPersistedSessionMeta();

  try {
    if (meta?.connector === "walletconnect") {
      const wcProvider = await getOrInitWalletConnectProvider();
      if (wcProvider.session && wcProvider.accounts?.length) {
        const address = wcProvider.accounts[0] as Address;
        return {
          address,
          walletClient: buildWalletClient(address, wcProvider),
          provider: wcProvider,
          connector: "walletconnect",
          walletName: "WalletConnect",
        };
      }
      wcProviderSingleton = null;
      return null;
    }

    // Give EIP-6963 extensions & mobile wallet webviews 250ms to announce on cold boot
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    await new Promise((r) => setTimeout(r, 250));

    let provider: Eip1193Provider | undefined;
    if (meta?.connector === "eip6963" && meta.rdns) {
      provider = discoveredMap.get(meta.rdns)?.provider;
    }
    if (!provider) {
      provider = window.ethereum as Eip1193Provider | undefined;
    }
    if (!provider) return null;

    const accounts = (await provider.request({ method: "eth_accounts" })) as string[];
    if (!accounts?.length) return null;
    const address = accounts[0] as Address;
    const connector = meta?.connector === "eip6963" ? "eip6963" : "injected";
    const walletName = meta?.walletName || detectLegacyWalletName();
    return {
      address,
      walletClient: buildWalletClient(address, provider),
      provider,
      connector,
      walletName,
      rdns: meta?.rdns,
    };
  } catch {
    return null;
  }
}

export async function disconnectWalletSession(session: ConnectedWalletSession | null): Promise<void> {
  clearPersistedWalletMeta();
  try {
    if (session?.connector === "walletconnect" && session.provider?.disconnect) {
      await session.provider.disconnect();
    }
  } catch {
    // ignore disconnect errors
  } finally {
    if (session?.connector === "walletconnect") {
      wcProviderSingleton = null;
    }
  }
}
