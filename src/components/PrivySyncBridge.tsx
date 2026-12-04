import { useEffect, useRef } from "react";
import { usePrivy, useWallets } from "@privy-io/react-auth";
import { createWalletClient, custom, type Address } from "viem";
import { arbitrum } from "viem/chains";
import type { ConnectedWalletSession, Eip1193Provider } from "../lib/wallet";

export interface PrivyBridgeControls {
  ready: boolean;
  authenticated: boolean;
  login: () => void;
  logout: () => Promise<void>;
}

/**
 * Headless bridge that connects Privy (Email / Google / Telegram / Embedded Wallet)
 * into SnapPerp's unified EIP-1193 ConnectedWalletSession!
 */
export default function PrivySyncBridge({
  onControls,
  onPrivyWalletReady,
}: {
  onControls: (ctrl: PrivyBridgeControls) => void;
  onPrivyWalletReady: (session: ConnectedWalletSession | null) => void;
}) {
  const { ready, authenticated, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const syncedAddrRef = useRef<string | null>(null);

  useEffect(() => {
    onControls({ ready, authenticated, login, logout });
  }, [ready, authenticated, login, logout, onControls]);

  useEffect(() => {
    if (!ready) return;
    if (!authenticated || !wallets.length) {
      if (syncedAddrRef.current) {
        syncedAddrRef.current = null;
        onPrivyWalletReady(null);
      }
      return;
    }

    const active = wallets[0];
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
