import { X, Smartphone, QrCode, Wallet, ExternalLink, Sparkles } from "lucide-react";
import type { DiscoveredWallet } from "../lib/wallet";
import Teddy from "./Teddy";

export default function WalletConnectModal({
  open,
  onClose,
  discoveredWallets,
  privyAvailable,
  privyReady,
  busy,
  onPrivyLogin,
  onSelectInjected,
  onSelectWalletConnect,
}: {
  open: boolean;
  onClose: () => void;
  discoveredWallets: DiscoveredWallet[];
  privyAvailable: boolean;
  privyReady: boolean;
  busy: boolean;
  onPrivyLogin: (method?: "google" | "email" | "all") => void;
  onSelectInjected: (wallet?: DiscoveredWallet) => Promise<void>;
  onSelectWalletConnect: () => Promise<void>;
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
              <div className="font-display font-bold text-xl leading-none">Login / Connect</div>
              <div className="text-[11px] font-extrabold text-muted mt-0.5">
                Instant phone login · 100% non-custodial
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

        {/* HERO: Direct 1-Tap Phone Login (Google + Email / Passkey — auto-creates wallet!) */}
        {privyAvailable && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={busy || !privyReady}
                onClick={() => onPrivyLogin("google")}
                className="py-3 px-3 rounded-[18px] bg-lemon sticker press flex flex-col items-center justify-center gap-0.5 text-center"
              >
                <span className="font-display font-bold text-[14.5px] leading-tight">
                  {privyReady ? "G  Google" : "Loading…"}
                </span>
                <span className="text-[10px] font-extrabold text-ink/75">1-Tap Account</span>
              </button>
              <button
                disabled={busy || !privyReady}
                onClick={() => onPrivyLogin("email")}
                className="py-3 px-3 rounded-[18px] bg-long-tint sticker press flex flex-col items-center justify-center gap-0.5 text-center"
              >
                <span className="font-display font-bold text-[14.5px] leading-tight inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Email / Passkey
                </span>
                <span className="text-[10px] font-extrabold text-long-ink">Auto Wallet · Phone</span>
              </button>
            </div>
            <div className="text-[10px] font-bold text-muted text-center">
              Zero seed phrases — auto-creates your non-custodial trading wallet.
            </div>
          </div>
        )}

        {/* Detected Browser / Extension Wallets (EIP-6963) */}
        {discoveredWallets.length > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="text-[11px] font-extrabold text-muted uppercase tracking-wider px-1">
              Browser Wallets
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
                <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-long-tint text-long-ink border border-ink">
                  Connect
                </span>
              </button>
            ))}
          </div>
        ) : hasWindowEth ? (
          <button
            disabled={busy}
            onClick={() => onSelectInjected(undefined)}
            className="w-full h-12 py-2.5 px-4 rounded-[16px] bg-white sticker-sm press flex items-center justify-between"
          >
            <span className="font-display font-bold text-sm inline-flex items-center gap-2">
              <Wallet className="w-4 h-4" /> Browser Wallet
            </span>
            <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-long-tint text-long-ink border border-ink">
              Detected
            </span>
          </button>
        ) : null}

        {/* WalletConnect v2 SDK */}
        <button
          disabled={busy}
          onClick={onSelectWalletConnect}
          className="w-full py-2.5 px-3.5 rounded-[16px] bg-aqua sticker-sm press flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5 text-left">
            <div className="w-8 h-8 rounded-xl bg-white border-2 border-ink flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4 text-ink" />
            </div>
            <div>
              <div className="font-display font-bold text-sm leading-tight">WalletConnect QR</div>
              <div className="text-[10.5px] font-extrabold text-ink/80">
                External MetaMask / Rabby / Phantom / Trust
              </div>
            </div>
          </div>
        </button>

        {/* Smartphone App Deep Links */}
        <div className="bg-white rounded-[18px] border-2 border-ink p-2.5 flex flex-col gap-2">
          <div className="text-[10.5px] font-extrabold text-muted flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5" /> Or open in external wallet browser:
          </div>
          <div className="grid grid-cols-3 gap-1.5">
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
          </div>
        </div>
      </div>
    </div>
  );
}
