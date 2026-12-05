import { useCallback, useEffect, useRef } from "react";
import { useCreateWallet, usePrivy, useWallets } from "@privy-io/react-auth";
import type { Address } from "viem";
import { buildWalletClient, type ConnectedWalletSession, type Eip1193Provider } from "../lib/wallet";

export interface PrivyBridgeControls {
  ready: boolean;
  authenticated: boolean;
  login: () => void;
  ensureSession: () => Promise<void>;
  logout: () => Promise<void>;
}

/**
 * Headless bridge connecting Privy (Email / Google / Apple / Passkey + Auto-Created Embedded Wallet)
 * into SnapPerp's unified EIP-1193 session.
 * - Never throws "User is already logged in" if session already exists
 * - Never overwrites an external wallet (MetaMask / Rabby / WalletConnect)
 * - Chain-agnostic viem WalletClient (no ChainMismatchError on Base/Mainnet/Arbitrum)
 */
export default function PrivySyncBridge({
  externalWalletActive,
  onControls,
  onPrivyWalletReady,
}: {
  externalWalletActive: boolean;
  onControls: (ctrl: PrivyBridgeControls) => void;
  onPrivyWalletReady: (session: ConnectedWalletSession | null) => void;
}) {
  const { ready, authenticated, login, logout } = usePrivy();
  const { wallets, ready: walletsReady } = useWallets();
  const { createWallet } = useCreateWallet();
  const syncedAddrRef = useRef<string | null>(null);
  const creatingRef = useRef<boolean>(false);

  const syncActivePrivyWallet = useCallback(async () => {
    if (!ready || !authenticated) return;
    let active = wallets.find((w) => w.walletClientType === "privy") || wallets[0];
    if (!active && !creatingRef.current) {
      creatingRef.current = true;
      try {
        await createWallet();
      } catch {
        // ignore if already exists
      } finally {
        creatingRef.current = false;
      }
      return;
    }
    if (!active?.address) return;
    const addr = active.address as Address;
    try {
      const prov = await active.getEthereumProvider();
      if (!prov) return;
      const eip = prov as unknown as Eip1193Provider;
      const label =
        active.walletClientType === "privy"
          ? "Privy"
          : active.walletClientType
            ? active.walletClientType.charAt(0).toUpperCase() + active.walletClientType.slice(1)
            : "Privy Wallet";
      syncedAddrRef.current = addr;
      onPrivyWalletReady({
        address: addr,
        provider: eip,
        walletClient: buildWalletClient(addr, eip),
        connector: "privy",
        walletName: label,
      });
    } catch {
      // ignore transient provider init errors
    }
  }, [ready, authenticated, wallets, createWallet, onPrivyWalletReady]);

  useEffect(() => {
    onControls({
      ready,
      authenticated,
      login: () => {
        if (authenticated) {
          void syncActivePrivyWallet();
        } else {
          login();
        }
      },
      ensureSession: syncActivePrivyWallet,
      logout: async () => {
        syncedAddrRef.current = null;
        await logout();
      },
    });
  }, [ready, authenticated, login, logout, syncActivePrivyWallet, onControls]);

  // Auto-provision embedded wallet when authenticated via Email/Google/Passkey with 0 wallets
  useEffect(() => {
    if (!ready || !walletsReady || !authenticated) {
      creatingRef.current = false;
      return;
    }
    const hasEmbedded = wallets.some((w) => w.walletClientType === "privy");
    if (!hasEmbedded && wallets.length === 0 && !creatingRef.current) {
      creatingRef.current = true;
      createWallet()
        .catch(() => {
          // ignore race
        })
        .finally(() => {
          creatingRef.current = false;
        });
    }
  }, [ready, walletsReady, authenticated, wallets, createWallet]);

  // Sync Privy wallet into App ONLY if user isn't currently connected with an external wallet
  useEffect(() => {
    if (!ready) return;
    if (!authenticated) {
      if (syncedAddrRef.current) {
        syncedAddrRef.current = null;
        if (!externalWalletActive) onPrivyWalletReady(null);
      }
      return;
    }
    if (externalWalletActive || !wallets.length) return;

    const active = wallets.find((w) => w.walletClientType === "privy") || wallets[0];
    if (!active?.address) return;
    if (syncedAddrRef.current?.toLowerCase() === active.address.toLowerCase()) return;

    void syncActivePrivyWallet();
  }, [ready, authenticated, wallets, externalWalletActive, syncActivePrivyWallet, onPrivyWalletReady]);

  return null;
}
