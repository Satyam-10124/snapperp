import { X, Smartphone, QrCode, Wallet, ExternalLink, Sparkles, RotateCcw } from "lucide-react";
import type { DiscoveredWallet } from "../lib/wallet";
import Teddy from "./Teddy";

export default function WalletConnectModal({
  open,
  onClose,
  discoveredWallets,
  privyAvailable,
  privyReady,
  privyAuthenticated = false,
  busy,
  onPrivyLogin,
  onSelectInjected,
  onSelectWalletConnect,
  onResetWalletCache,
}: {
  open: boolean;
  onClose: () => void;
  discoveredWallets: DiscoveredWallet[];
  privyAvailable: boolean;
  privyReady: boolean;
  privyAuthenticated?: boolean;
  busy: boolean;
  onPrivyLogin: () => void;
  onSelectInjected: (wallet?: DiscoveredWallet) => Promise<void>;
  onSelectWalletConnect: () => Promise<void>;
  onResetWalletCache?: () => void;
}) {
  if (!open) return null;

  const hasWindowEth = typeof window !== "undefined" && Boolean(window.ethereum);
  const currentHostUrl =
    typeof window !== "undefined" ? window.location.href : "https://snapperp.tech";
  const hostNoProto = currentHostUrl.replace(/^https?:\/\//, "");

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[410px] bg-ground rounded-[28px] sticker-lg p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Teddy size={40} mood="happy" />
            <div>
              <div className="font-display font-bold text-xl leading-none">Connect Wallet</div>
              <div className="text-[11px] font-extrabold text-muted mt-0.5">
                Mobile &amp; desktop · 100% non-custodial
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-white sticker-sm press flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. In-App Mobile Wallet / Browser Extension Wallets (Instant 1-Tap if detected!) */}
        {discoveredWallets.length > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="text-[11px] font-extrabold text-muted uppercase tracking-wider px-1">
              Detected Wallets (1-Tap)
            </div>
            {discoveredWallets.map((w) => (
              <button
                key={w.rdns}
                disabled={busy}
                onClick={() => onSelectInjected(w)}
                className="w-full h-12 py-2 px-3.5 rounded-[16px] bg-white sticker-sm press flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {w.icon ? (
                    <img
                      src={w.icon}
                      alt={w.name}
                      className="w-6 h-6 rounded-lg border border-ink/20 shrink-0"
                    />
                  ) : (
                    <Wallet className="w-5 h-5 shrink-0" />
                  )}
                  <span className="font-display font-bold text-sm truncate">{w.name}</span>
                </div>
                <span className="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-long text-ink border border-ink">
                  {busy ? "Connecting…" : "Connect"}
                </span>
              </button>
            ))}
          </div>
        ) : hasWindowEth ? (
          <button
            disabled={busy}
            onClick={() => onSelectInjected(undefined)}
            className="w-full h-12 py-2.5 px-4 rounded-[16px] bg-long sticker-sm press flex items-center justify-between"
          >
            <span className="font-display font-bold text-sm inline-flex items-center gap-2 text-ink">
              <Wallet className="w-4 h-4" /> Connect Browser Wallet
            </span>
            <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-white text-ink border border-ink">
              {busy ? "Connecting…" : "1-Tap"}
            </span>
          </button>
        ) : null}

        {/* 2. Instant Mobile Phone Account (Email / Google / Passkey via Privy — zero popups!) */}
        {privyAvailable && (
          <button
            disabled={busy || !privyReady}
            onClick={onPrivyLogin}
            className="w-full py-3 px-4 rounded-[18px] bg-lemon sticker press flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white border-2 border-ink flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-ink" />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-[14.5px] leading-tight text-ink">
                  {!privyReady
                    ? "Loading instant login…"
                    : privyAuthenticated
                      ? "Reconnect Privy Wallet"
                      : "Instant Login (Email / Google / Passkey)"}
                </div>
                <div className="text-[10.5px] font-extrabold text-ink/75">
                  Best on mobile Safari &amp; Chrome · auto-creates wallet
                </div>
              </div>
            </div>
          </button>
        )}

        {/* 3. WalletConnect v2 (Optional-Chain Mode — works with EVERY mobile wallet!) */}
        <button
          disabled={busy}
          onClick={onSelectWalletConnect}
          className="w-full py-3 px-4 rounded-[18px] bg-aqua sticker-sm press flex items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white border-2 border-ink flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4 text-ink" />
            </div>
            <div>
              <div className="font-display font-bold text-sm leading-tight text-ink">
                {busy ? "Opening WalletConnect…" : "WalletConnect (Mobile & QR)"}
              </div>
              <div className="text-[10.5px] font-extrabold text-ink/80">
                Zerion · MetaMask · Rabby · Phantom · Trust · Coinbase
              </div>
            </div>
          </div>
        </button>

        {/* 4. Direct Mobile Wallet Browser Deep Links */}
        <div className="bg-white rounded-[18px] border-2 border-ink p-3 flex flex-col gap-2">
          <div className="text-[10.5px] font-extrabold text-muted flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5" /> Or open directly inside your wallet app:
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <a
              href={`https://metamask.app.link/dapp/${hostNoProto}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-2 rounded-xl bg-ground border border-ink text-center text-[11px] font-extrabold hover:bg-lemon transition-colors inline-flex items-center justify-center gap-1"
            >
              MetaMask <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <a
              href={`https://phantom.app/ul/browse/${encodeURIComponent(currentHostUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-2 rounded-xl bg-ground border border-ink text-center text-[11px] font-extrabold hover:bg-lilac transition-colors inline-flex items-center justify-center gap-1"
            >
              Phantom <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <a
              href={`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(currentHostUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-2 rounded-xl bg-ground border border-ink text-center text-[11px] font-extrabold hover:bg-ice transition-colors inline-flex items-center justify-center gap-1"
            >
              Coinbase <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <a
              href={`https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(currentHostUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-2 rounded-xl bg-ground border border-ink text-center text-[11px] font-extrabold hover:bg-aqua transition-colors inline-flex items-center justify-center gap-1"
            >
              Trust <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>

        {/* 5. One-Tap Stuck Session Recovery for Mobile Safari/Chrome */}
        {onResetWalletCache && (
          <button
            type="button"
            onClick={onResetWalletCache}
            className="text-center text-[11px] font-extrabold text-muted hover:text-ink inline-flex items-center justify-center gap-1 py-0.5"
          >
            <RotateCcw className="w-3 h-3" /> Having trouble connecting? Reset cached wallet session
          </button>
        )}
      </div>
    </div>
  );
}
