import { useEffect, useRef } from "react";
import { useCreateWallet, usePrivy, useWallets } from "@privy-io/react-auth";
import { createWalletClient, custom, type Address } from "viem";
import { arbitrum } from "viem/chains";
import type { ConnectedWalletSession, Eip1193Provider } from "../lib/wallet";

export interface PrivyBridgeControls {
  ready: boolean;
  authenticated: boolean;
  login: (opts?: { loginMethods?: Array<"email" | "google" | "apple" | "passkey" | "wallet"> }) => void;
  logout: () => Promise<void>;
}

/**
 * Headless bridge that connects Privy (Google / Email / Apple / Passkey + Auto-Created Embedded Wallet)
 * into SnapPerp's unified EIP-1193 ConnectedWalletSession with ZERO extra mobile confirmation popups!
 */
export default function PrivySyncBridge({
  onControls,
  onPrivyWalletReady,
}: {
  onControls: (ctrl: PrivyBridgeControls) => void;
  onPrivyWalletReady: (session: ConnectedWalletSession | null) => void;
}) {
  const { ready, authenticated, login, logout } = usePrivy();
  const { wallets, ready: walletsReady } = useWallets();
  const { createWallet } = useCreateWallet();
  const syncedAddrRef = useRef<string | null>(null);
  const creatingRef = useRef<boolean>(false);

  useEffect(() => {
    onControls({
      ready,
      authenticated,
      login: (opts) => login(opts as any),
      logout,
    });
  }, [ready, authenticated, login, logout, onControls]);

  // Auto-provision an embedded Ethereum wallet if user signed in via Google/Email/Passkey without one!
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
          // ignore if already exists or race condition
        })
        .finally(() => {
          creatingRef.current = false;
        });
    }
  }, [ready, walletsReady, authenticated, wallets, createWallet]);

  useEffect(() => {
    if (!ready) return;
    if (!authenticated || !wallets.length) {
      if (syncedAddrRef.current) {
        syncedAddrRef.current = null;
        onPrivyWalletReady(null);
      }
      return;
    }

    // Prefer Privy embedded wallet for smooth zero-popup mobile 1-tap signing
    const active = wallets.find((w) => w.walletClientType === "privy") || wallets[0];
    if (!active?.address) return;
    const addr = active.address as Address;
    if (syncedAddrRef.current?.toLowerCase() === addr.toLowerCase()) return;

    let cancelled = false;
    active
      .getEthereumProvider()
      .then((prov) => {
        if (cancelled || !prov) return;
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
          walletClient: createWalletClient({
            account: addr,
            chain: arbitrum,
            transport: custom(eip as any),
          }),
          connector: "injected",
          walletName: label,
        });
      })
      .catch(() => {
        // ignore transient provider init errors
      });

    return () => {
      cancelled = true;
    };
  }, [ready, authenticated, wallets, onPrivyWalletReady]);

  return null;
}
