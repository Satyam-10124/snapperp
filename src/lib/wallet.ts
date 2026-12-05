import { createWalletClient, custom, type Address, type WalletClient } from "viem";
import { arbitrum } from "viem/chains";

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
  disconnect?: () => Promise<void>;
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
  connector: "eip6963" | "injected" | "walletconnect";
  walletName: string;
  rdns?: string;
}

const SESSION_META_KEY = "snapperp_wallet_session_v2";
const APP_URL =
  (import.meta.env.VITE_APP_URL as string | undefined) ||
  (typeof window !== "undefined" ? window.location.origin : "https://snapperp.tech");

// WalletConnect Cloud / Reown Project ID (override with VITE_WC_PROJECT_ID in .env)
export const WC_PROJECT_ID =
  (import.meta.env.VITE_WC_PROJECT_ID as string | undefined) ||
  "3fcc6bba6f1de962d911bb5b5c3dba68";

let wcProviderSingleton: any = null;

// EIP-6963 Multi-Wallet Discovery Registry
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

function buildClient(address: Address, provider: Eip1193Provider): WalletClient {
  return createWalletClient({
    account: address,
    chain: arbitrum,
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

function readPersistedSessionMeta(): {
  connector: "eip6963" | "injected" | "walletconnect";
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

/** Connect via a specific EIP-6963 browser wallet or fallback window.ethereum */
export async function connectInjectedWallet(wallet?: DiscoveredWallet): Promise<ConnectedWalletSession> {
  const provider = wallet?.provider || (window.ethereum as Eip1193Provider | undefined);
  if (!provider) {
    throw new Error("No browser wallet found. Use WalletConnect or open in MetaMask / Phantom app!");
  }
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts?.length) throw new Error("Wallet connection rejected.");

  const address = accounts[0] as Address;
  const connector = wallet ? "eip6963" : "injected";
  const walletName = wallet?.name || detectLegacyWalletName();

  persistSessionMeta({ connector, walletName, rdns: wallet?.rdns, address });
  return {
    address,
    walletClient: buildClient(address, provider),
    provider,
    connector,
    walletName,
    rdns: wallet?.rdns,
  };
}

function detectLegacyWalletName(): string {
  const eth = window.ethereum;
  if (!eth) return "Wallet";
  if (eth.isRabby) return "Rabby";
  if (eth.isPhantom) return "Phantom";
  if (eth.isCoinbaseWallet) return "Coinbase Wallet";
  if (eth.isMetaMask) return "MetaMask";
  return "Browser Wallet";
}

async function getOrInitWalletConnectProvider(): Promise<any> {
  if (wcProviderSingleton) return wcProviderSingleton;
  const mod = await import("@walletconnect/ethereum-provider");
  const EthereumProvider = mod.EthereumProvider || (mod as any).default;
  wcProviderSingleton = await EthereumProvider.init({
    projectId: WC_PROJECT_ID,
    chains: [42161], // Arbitrum One (Hyperliquid native chain)
    optionalChains: [8453, 1], // Base + Mainnet for Relay deposits
    showQrModal: true,
    qrModalOptions: {
      themeMode: "light",
      themeVariables: {
        "--wcm-accent-color": "#16122B",
        "--wcm-background-color": "#F1ECFF",
        "--wcm-z-index": "9999",
      },
    },
    metadata: {
      name: "SnapPerp",
      description: "Cute 1-Tap 3-DEX Perp Scalper on Hyperliquid & Lighter",
      url: APP_URL,
      icons: [`${APP_URL}/favicon.ico`],
    },
  });
  return wcProviderSingleton;
}

/** Connect via WalletConnect v2 (QR on desktop, native mobile wallet chooser on iOS/Android!) */
export async function connectWalletConnect(): Promise<ConnectedWalletSession> {
  const wcProvider = await getOrInitWalletConnectProvider();
  const accounts = (await wcProvider.enable()) as string[];
  if (!accounts?.length) throw new Error("WalletConnect session cancelled.");
  const address = accounts[0] as Address;
  persistSessionMeta({ connector: "walletconnect", walletName: "WalletConnect", address });
  return {
    address,
    walletClient: buildClient(address, wcProvider),
    provider: wcProvider,
    connector: "walletconnect",
    walletName: "WalletConnect",
  };
}

/** Silently restores wallet session on page reload OR auto-connects inside mobile wallet browsers! */
export async function restoreWalletSession(): Promise<ConnectedWalletSession | null> {
  const meta = readPersistedSessionMeta();

  try {
    if (meta?.connector === "walletconnect") {
      const wcProvider = await getOrInitWalletConnectProvider();
      if (wcProvider.session && wcProvider.accounts?.length) {
        const address = wcProvider.accounts[0] as Address;
        return {
          address,
          walletClient: buildClient(address, wcProvider),
          provider: wcProvider,
          connector: "walletconnect",
          walletName: "WalletConnect",
        };
      }
      return null;
    }

    // Give EIP-6963 browser extensions 180ms to announce themselves on cold reload
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    await new Promise((r) => setTimeout(r, 180));

    let provider: Eip1193Provider | undefined;
    if (meta?.connector === "eip6963" && meta.rdns) {
      provider = discoveredMap.get(meta.rdns)?.provider;
    }
    if (!provider) {
      provider = window.ethereum as Eip1193Provider | undefined;
    }
    if (!provider) return null;

    // Works both when restoring prior session AND when opened inside MetaMask/Phantom/Rabby mobile browser!
    const accounts = (await provider.request({ method: "eth_accounts" })) as string[];
    if (!accounts?.length) return null;
    const address = accounts[0] as Address;
    const connector = meta?.connector || "injected";
    const walletName = meta?.walletName || detectLegacyWalletName();
    return {
      address,
      walletClient: buildClient(address, provider),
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
  }
}
