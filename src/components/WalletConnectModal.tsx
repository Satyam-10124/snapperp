import { X, Smartphone, QrCode, Wallet, ExternalLink } from "lucide-react";
import type { DiscoveredWallet } from "../lib/wallet";
import Teddy from "./Teddy";

export default function WalletConnectModal({
  open,
  onClose,
  discoveredWallets,
  busy,
  onSelectInjected,
  onSelectWalletConnect,
}: {
  open: boolean;
  onClose: () => void;
  discoveredWallets: DiscoveredWallet[];
  busy: boolean;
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
        className="w-full max-w-[400px] bg-ground rounded-[28px] sticker-lg p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Teddy size={40} mood="happy" />
            <div>
              <div className="font-display font-bold text-xl leading-none">Connect Wallet</div>
              <div className="text-[11px] font-extrabold text-muted mt-0.5">
                100% non-custodial · stays logged in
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

        {/* Detected Browser / Extension Wallets (EIP-6963) */}
        {discoveredWallets.length > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="text-[11px] font-extrabold text-muted uppercase tracking-wider px-1">
              Detected Wallets
            </div>
            {discoveredWallets.map((w) => (
              <button
                key={w.rdns}
                disabled={busy}
                onClick={() => onSelectInjected(w)}
                className="w-full h-13 py-2.5 px-3.5 rounded-[18px] bg-white sticker-sm press flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {w.icon ? (
                    <img
                      src={w.icon}
                      alt={w.name}
                      className="w-7 h-7 rounded-lg border border-ink/20 shrink-0"
                    />
                  ) : (
                    <Wallet className="w-6 h-6 shrink-0" />
                  )}
                  <span className="font-display font-bold text-base truncate">{w.name}</span>
                </div>
                <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-long-tint text-long-ink border border-ink">
                  Instant
                </span>
              </button>
            ))}
          </div>
        ) : hasWindowEth ? (
          <button
            disabled={busy}
            onClick={() => onSelectInjected(undefined)}
            className="w-full h-13 py-3 px-4 rounded-[18px] bg-white sticker-sm press flex items-center justify-between"
          >
            <span className="font-display font-bold text-base inline-flex items-center gap-2">
              <Wallet className="w-5 h-5" /> Browser Wallet
            </span>
            <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-long-tint text-long-ink border border-ink">
              Detected
            </span>
          </button>
        ) : null}

        {/* WalletConnect v2 SDK (Smartphones + QR Code!) */}
        <div className="flex flex-col gap-2">
          <div className="text-[11px] font-extrabold text-muted uppercase tracking-wider px-1">
            Mobile &amp; QR Connect
          </div>
          <button
            disabled={busy}
            onClick={onSelectWalletConnect}
            className="w-full py-3 px-4 rounded-[18px] bg-aqua sticker press flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 text-left">
              <div className="w-9 h-9 rounded-xl bg-white border-2 border-ink flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5 text-ink" />
              </div>
              <div>
                <div className="font-display font-bold text-base leading-tight">WalletConnect</div>
                <div className="text-[11px] font-extrabold text-ink/80">
                  MetaMask, Rabby, Phantom, Rainbow, Trust
                </div>
              </div>
            </div>
            <span className="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-lemon border border-ink shrink-0">
              Mobile
            </span>
          </button>
        </div>

        {/* 1-Tap Smartphone App Deep Links (if opening from Safari / Chrome on phone) */}
        <div className="bg-white rounded-[20px] border-2 border-ink p-3 flex flex-col gap-2">
          <div className="text-[11px] font-extrabold text-muted flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5" /> On a smartphone? Open directly in wallet browser:
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <a
              href={`https://metamask.app.link/dapp/${hostNoProto}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2 px-2 rounded-xl bg-ground border border-ink text-center text-[11px] font-extrabold hover:bg-lemon transition-colors inline-flex items-center justify-center gap-1"
            >
              MetaMask <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <a
              href={`https://phantom.app/ul/browse/${encodeURIComponent(currentHostUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2 px-2 rounded-xl bg-ground border border-ink text-center text-[11px] font-extrabold hover:bg-lilac transition-colors inline-flex items-center justify-center gap-1"
            >
              Phantom <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <a
              href={`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(currentHostUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2 px-2 rounded-xl bg-ground border border-ink text-center text-[11px] font-extrabold hover:bg-ice transition-colors inline-flex items-center justify-center gap-1"
            >
              Coinbase <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
