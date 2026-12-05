import { useEffect, useState } from "react";
import {
  X,
  Smartphone,
  QrCode,
  Wallet,
  ExternalLink,
  Sparkles,
  RotateCcw,
  Copy,
  Check,
  ArrowLeft,
} from "lucide-react";
import QRCode from "qrcode";
import type { DiscoveredWallet } from "../lib/wallet";
import Teddy from "./Teddy";

const WC_MOBILE_WALLETS = [
  {
    name: "Zerion",
    color: "bg-[#E9F1FF] hover:bg-[#D8E7FF]",
    buildUrl: (uri: string) => `https://wallet.zerion.io/wc?uri=${encodeURIComponent(uri)}`,
  },
  {
    name: "MetaMask",
    color: "bg-lemon/70 hover:bg-lemon",
    buildUrl: (uri: string) => `https://metamask.app.link/wc?uri=${encodeURIComponent(uri)}`,
  },
  {
    name: "Phantom",
    color: "bg-lilac/80 hover:bg-lilac",
    buildUrl: (uri: string) => `https://phantom.app/ul/v1/wc?uri=${encodeURIComponent(uri)}`,
  },
  {
    name: "Trust Wallet",
    color: "bg-aqua/75 hover:bg-aqua",
    buildUrl: (uri: string) => `https://link.trustwallet.com/wc?uri=${encodeURIComponent(uri)}`,
  },
  {
    name: "Rainbow",
    color: "bg-ice hover:bg-aqua",
    buildUrl: (uri: string) => `https://rnbwapp.com/wc?uri=${encodeURIComponent(uri)}`,
  },
  {
    name: "Coinbase",
    color: "bg-ground hover:bg-ice",
    buildUrl: (uri: string) => `https://go.cb-w.com/wc?uri=${encodeURIComponent(uri)}`,
  },
];

export default function WalletConnectModal({
  open,
  onClose,
  discoveredWallets,
  privyAvailable,
  privyReady,
  privyAuthenticated = false,
  busy,
  wcUri = null,
  onCancelWc,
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
  wcUri?: string | null;
  onCancelWc?: () => void;
  onPrivyLogin: () => void;
  onSelectInjected: (wallet?: DiscoveredWallet) => Promise<void>;
  onSelectWalletConnect: () => Promise<void>;
  onResetWalletCache?: () => void;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);

  useEffect(() => {
    if (!wcUri) {
      setQrDataUrl(null);
      return;
    }
    let alive = true;
    QRCode.toDataURL(wcUri, {
      width: 240,
      margin: 2,
      color: { dark: "#16122B", light: "#FFFFFF" },
    })
      .then((url: string) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setQrDataUrl(null);
      });
    return () => {
      alive = false;
    };
  }, [wcUri]);

  if (!open) return null;

  const hasWindowEth = typeof window !== "undefined" && Boolean(window.ethereum);
  const currentHostUrl =
    typeof window !== "undefined" ? window.location.href : "https://snapperp.tech";
  const hostNoProto = currentHostUrl.replace(/^https?:\/\//, "");

  async function copyUri() {
    if (!wcUri) return;
    try {
      await navigator.clipboard.writeText(wcUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] bg-ground rounded-[28px] sticker-lg p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Teddy size={40} mood="happy" />
            <div>
              <div className="font-display font-bold text-xl leading-none">
                {wcUri ? "Approve in Wallet" : "Connect Wallet"}
              </div>
              <div className="text-[11px] font-extrabold text-muted mt-0.5">
                {wcUri
                  ? "Pairing live on relay · Tap wallet or scan QR"
                  : "Mobile & desktop · 100% non-custodial"}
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

        {/* ACTIVE WALLETCONNECT PAIRING SHEET (Relay-committed URI — zero deprecated modal race!) */}
        {wcUri ? (
          <div className="flex flex-col gap-3">
            <div className="bg-white rounded-[20px] border-2 border-ink p-3.5 flex flex-col gap-2.5">
              <div className="text-[11px] font-extrabold text-muted uppercase tracking-wider">
                Tap on Mobile (Instant Universal Link)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {WC_MOBILE_WALLETS.map((w) => (
                  <a
                    key={w.name}
                    href={w.buildUrl(wcUri)}
                    rel="noopener noreferrer"
                    className={`h-11 px-3 rounded-[14px] border-2 border-ink font-display font-bold text-[13px] text-ink press flex items-center justify-between ${w.color}`}
                  >
                    <span>{w.name}</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                  </a>
                ))}
              </div>
              <p className="text-[11px] font-bold text-muted m-0 leading-snug">
                Approve the prompt in your wallet app, then switch right back to this tab.
              </p>
            </div>

            {qrDataUrl && (
              <div className="bg-white rounded-[20px] border-2 border-ink p-3.5 flex flex-col items-center gap-2">
                <div className="text-[11px] font-extrabold text-muted uppercase tracking-wider">
                  Or Scan QR from Mobile Wallet
                </div>
                <img
                  src={qrDataUrl}
                  alt="WalletConnect QR"
                  className="w-[188px] h-[188px] rounded-xl border border-ink/15"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={copyUri}
                className="h-10 rounded-[14px] bg-white sticker-sm press font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
              >
                {copiedUri ? <Check className="w-3.5 h-3.5 text-long-ink" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedUri ? "WC Link Copied" : "Copy WC Link"}
              </button>
              <button
                type="button"
                onClick={() => {
                  onCancelWc?.();
                }}
                className="h-10 rounded-[14px] bg-white sticker-sm press font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            </div>
          </div>
        ) : (
          <>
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

            {/* 2. Instant Mobile Phone Account (Email / Google / Passkey via Privy — auto-enabled once origin is whitelisted) */}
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

            {/* 3. WalletConnect v2 (Native Relay-Committed Universal Links + QR) */}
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
                    {busy ? "Preparing fresh pairing link…" : "WalletConnect (Mobile & QR)"}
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
          </>
        )}
      </div>
    </div>
  );
}
