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
const WC_PID_MARKER_KEY = "snapperp_wc_pid_v2";
const APP_URL =
  (import.meta.env.VITE_APP_URL as string | undefined) ||
  (typeof window !== "undefined" ? window.location.origin : "https://snapperp.tech");

// Verified Reown / WalletConnect Cloud Project ID (tested live against relay.walletconnect.org & explorer-api)
export const WC_PROJECT_ID =
  (import.meta.env.VITE_WC_PROJECT_ID as string | undefined) ||
  "a64121febd4fccadb7f6984e35705a1f";

let wcProviderSingleton: any = null;
let wcVisibilityListenerBound = false;

/**
 * Checks whether the current browser origin is whitelisted in the configured Privy app.
 * Prevents users from hitting a 403 invalid_origin screen while still auto-enabling the
 * exact second https://snapperp.tech is added in Privy Dashboard (zero redeploy needed).
 */
export async function checkPrivyOriginAllowed(appId: string): Promise<boolean> {
  if (!appId || typeof window === "undefined") return false;
  try {
    const res = await fetch(`https://auth.privy.io/api/v1/apps/${encodeURIComponent(appId)}`, {
      headers: { "privy-app-id": appId },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { allowed_domains?: string[] };
    const domains = Array.isArray(data?.allowed_domains) ? data.allowed_domains : [];
    if (domains.length === 0) return true;
    const origin = window.location.origin.toLowerCase();
    const host = window.location.hostname.toLowerCase();
    return domains.some((d) => {
      const clean = String(d || "").trim().toLowerCase().replace(/\/+$/, "");
      if (!clean) return false;
      if (clean === "*" || clean === origin || clean === host) return true;
      if (clean.startsWith("*.")) {
        const suffix = clean.slice(1);
        return host.endsWith(suffix);
      }
      return false;
    });
  } catch {
    return false;
  }
}

/** Gently wakes up the WalletConnect v2 relay WebSocket when iOS Safari returns from Zerion/MetaMask/Rabby. */
export function resumeWalletConnectRelay(): void {
  try {
    const relayer = wcProviderSingleton?.signer?.client?.core?.relayer;
    if (!relayer) return;
    if (relayer.connected === false && typeof relayer.restartTransport === "function") {
      void relayer.restartTransport().catch(() => {});
    }
  } catch {
    // ignore
  }
}

function bindWcVisibilityWakeup(): void {
  if (typeof document === "undefined" || wcVisibilityListenerBound) return;
  wcVisibilityListenerBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      resumeWalletConnectRelay();
    }
  });
}

function purgeStaleProjectCacheIfNeeded(): void {
  if (typeof window === "undefined") return;
  try {
    const prev = localStorage.getItem(WC_PID_MARKER_KEY);
    if (prev !== WC_PROJECT_ID) {
      resetWalletCache();
      localStorage.setItem(WC_PID_MARKER_KEY, WC_PROJECT_ID);
    }
  } catch {
    // ignore
  }
}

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
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.startsWith("wc@2:") ||
          k.startsWith("snapperp_wc_") ||
          k.startsWith("W3M_") ||
          k.startsWith("@w3m/"))
      ) {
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
  if (eth.isZerion) return "Zerion";
  if (eth.isRabby) return "Rabby";
  if (eth.isPhantom) return "Phantom";
  if (eth.isRainbow) return "Rainbow";
  if (eth.isCoinbaseWallet) return "Coinbase Wallet";
  if (eth.isTrust || eth.isTrustWallet) return "Trust Wallet";
  if (eth.isOkxWallet || eth.isOKExWallet) return "OKX Wallet";
  if (eth.isMetaMask) return "MetaMask";
  return "Browser Wallet";
}

const WC_STORAGE_PREFIX = "snapperp_wc_v3";
let wcInitPromise: Promise<any> | null = null;

async function initFreshWalletConnectProvider(): Promise<any> {
  purgeStaleProjectCacheIfNeeded();
  bindWcVisibilityWakeup();
  const mod = await import("@walletconnect/ethereum-provider");
  const EthereumProvider = mod.EthereumProvider || (mod as any).default;
  // Isolated customStoragePrefix prevents storage collision with Privy's internal WC Core.
  // showQrModal: false replaces the deprecated @walletconnect/modal (which caused iOS Safari
  // "No pending requests for pairing" races) with our own relay-committed Universal Link UI.
  const provider = await EthereumProvider.init({
    projectId: WC_PROJECT_ID,
    optionalChains: [1, 42161, 8453],
    rpcMap: {
      1: "https://ethereum-rpc.publicnode.com",
      42161: "https://arb1.arbitrum.io/rpc",
      8453: "https://mainnet.base.org",
    },
    optionalMethods: [
      "eth_sendTransaction",
      "personal_sign",
      "eth_signTypedData",
      "eth_signTypedData_v3",
      "eth_signTypedData_v4",
      "wallet_switchEthereumChain",
      "wallet_addEthereumChain",
    ],
    optionalEvents: ["chainChanged", "accountsChanged"],
    showQrModal: false,
    customStoragePrefix: WC_STORAGE_PREFIX,
    metadata: {
      name: "SnapPerp",
      description: "0%-Fee Perp Trading Desk on Lighter & Hyperliquid",
      url: APP_URL,
      icons: [`${APP_URL}/favicon.png`],
    },
  } as any);
  wcProviderSingleton = provider;
  return provider;
}

async function getOrInitWalletConnectProvider(): Promise<any> {
  if (wcProviderSingleton) return wcProviderSingleton;
  if (!wcInitPromise) {
    wcInitPromise = initFreshWalletConnectProvider().catch((e) => {
      wcInitPromise = null;
      throw e;
    });
  }
  return wcInitPromise;
}

async function cleanupInactivePairings(wcProvider: any): Promise<void> {
  try {
    const pairing = wcProvider?.signer?.client?.core?.pairing;
    if (!pairing?.getPairings) return;
    const all = pairing.getPairings() || [];
    for (const p of all) {
      if (!p.active && p.topic) {
        await pairing.disconnect({ topic: p.topic }).catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Connect via WalletConnect v2 using a relay-committed pairing URI (no deprecated WCM modal).
 * Waits 350ms after display_uri so wc_sessionPropose is ACK'd in the relay mailbox before iOS
 * Safari switches into Zerion/MetaMask/Phantom/Trust.
 */
export async function connectWalletConnect(
  onUriReady?: (uri: string) => void
): Promise<ConnectedWalletSession> {
  const wcProvider = await getOrInitWalletConnectProvider();
  resumeWalletConnectRelay();

  // If already connected with a valid live session, return immediately
  if (wcProvider.session && wcProvider.accounts?.length) {
    const address = wcProvider.accounts[0] as Address;
    const peerName = wcProvider.session?.peer?.metadata?.name || "WalletConnect";
    persistSessionMeta({ connector: "walletconnect", walletName: peerName, address });
    return {
      address,
      walletClient: buildWalletClient(address, wcProvider),
      provider: wcProvider,
      connector: "walletconnect",
      walletName: peerName,
    };
  }

  await cleanupInactivePairings(wcProvider);

  const onDisplayUri = (uri: string) => {
    // Wait 350ms after display_uri so the relay publish ACK completes before iOS suspends Safari
    window.setTimeout(() => {
      onUriReady?.(uri);
    }, 350);
  };

  wcProvider.on?.("display_uri", onDisplayUri);
  try {
    const accounts = (await wcProvider.enable()) as string[];
    if (!accounts?.length) throw new Error("WalletConnect cancelled.");
    const address = accounts[0] as Address;
    const peerName = wcProvider.session?.peer?.metadata?.name || "WalletConnect";
    persistSessionMeta({ connector: "walletconnect", walletName: peerName, address });
    return {
      address,
      walletClient: buildWalletClient(address, wcProvider),
      provider: wcProvider,
      connector: "walletconnect",
      walletName: peerName,
    };
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (/expired|topic|proposal/i.test(msg)) {
      await cleanupInactivePairings(wcProvider);
      throw new Error("Pairing expired — tap WalletConnect again for a fresh link.");
    }
    throw err;
  } finally {
    wcProvider.removeListener?.("display_uri", onDisplayUri);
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
