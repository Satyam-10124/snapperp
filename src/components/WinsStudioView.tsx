import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { Copy, Download, ArrowLeft } from "lucide-react";
import type { DbSnapRecord, DbUserProfile } from "../lib/api";
import Teddy from "./Teddy";
import HoodieTed, { Pip, TealScene } from "./HoodieTed";
import { Flame, fmtPx, fmtPnl } from "./Bits";

const APP_ORIGIN =
  (import.meta.env.VITE_APP_URL as string | undefined) ||
  (typeof window !== "undefined" ? window.location.origin : "https://snapperp.tech");

export default function WinsStudioView({
  mode,
  closedTrades,
  selectedReceiptId,
  sharedSnap,
  onClearSharedSnap,
  user,
  onFindWall,
}: {
  mode: "PAPER" | "LIVE";
  closedTrades: DbSnapRecord[];
  selectedReceiptId: string | null;
  sharedSnap: DbSnapRecord | null;
  onClearSharedSnap: () => void;
  user: DbUserProfile | null;
  onFindWall: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(selectedReceiptId);
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedReceiptId) setSelectedId(selectedReceiptId);
  }, [selectedReceiptId]);

  // Strict dataset isolation: Practice Mode ONLY displays PAPER receipts; Real Mode ONLY displays LIVE receipts!
  const scopedTrades = closedTrades.filter((t) => t.mode === mode);
  const wins = scopedTrades.filter((t) => t.pnlUsd > 0);
  const totalNet = scopedTrades.reduce((a, t) => a + t.pnlUsd, 0);
  const winRate = scopedTrades.length ? Math.round((wins.length / scopedTrades.length) * 100) : 0;

  const activeTrade =
    sharedSnap ||
    scopedTrades.find((t) => t.id === selectedId) ||
    scopedTrades[0] ||
    null;

  const refCode = sharedSnap?.refCode || user?.refCode || "SNAPPERP";
  const handle = sharedSnap?.handle || user?.handle || "SnapPerp Trader";
  const streak = user?.streak ?? 0;

  if (!activeTrade) {
    return (
      <div className="px-5 pt-14 pb-28 lg:pb-8 flex flex-col items-center gap-4 text-center">
        <div className="w-32 h-32 rounded-full bg-lilac border-[2.5px] border-ink flex items-center justify-center animate-float">
          <Teddy size={102} mood="happy" />
        </div>
        <div className="font-display font-bold text-2xl">No receipts yet</div>
        <p className="text-muted font-bold text-sm m-0 max-w-[270px]">
          Close your first scalp to mint a shareable DB-backed receipt with exact Hyperliquid fills!
        </p>
        <button
          onClick={onFindWall}
          className="h-13 py-3 px-7 rounded-[18px] bg-lemon sticker press font-display font-bold text-lg"
        >
          Find a wall
        </button>
      </div>
    );
  }

  const hasFees = (activeTrade.feeUsd || 0) > 0;
  const grossPnl = activeTrade.grossPnlUsd ?? activeTrade.pnlUsd;
  const headlinePnl = activeTrade.mode === "LIVE" && hasFees ? grossPnl : activeTrade.pnlUsd;
  const isWin = headlinePnl >= 0;
  const pnlText = fmtPnl(headlinePnl);
  const shareUrl = `${APP_ORIGIN}/?copy=${encodeURIComponent(`${activeTrade.symbol}-${activeTrade.side}-flagship`)}&snap=${encodeURIComponent(activeTrade.id)}&ref=${encodeURIComponent(refCode)}`;
  const shareCopy = `${activeTrade.symbol}-PERP ${activeTrade.side} · ${pnlText} (${activeTrade.rMultiple >= 0 ? "+" : ""}${activeTrade.rMultiple.toFixed(2)}R) on SnapPerp — 1-tap copy setup:`;

  async function postOnXWithImage() {
    if (!cardRef.current) {
      openUrl(`https://x.com/intent/post?text=${encodeURIComponent(`${shareCopy}\n${shareUrl}`)}`);
      return;
    }
    setBusy(true);
    let imageCopied = false;
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      const blob = await (await fetch(dataUrl)).blob();
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        imageCopied = true;
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `snapperp-${activeTrade.symbol.toLowerCase()}-receipt.png`;
        a.click();
      }
    } catch {
      // Fallback: still open X intent cleanly
    } finally {
      setBusy(false);
    }
    toast.success(
      imageCopied
        ? "Receipt PNG copied to clipboard — press Cmd+V / Paste in your X post!"
        : "Receipt PNG saved — attach it to your X post!"
    );
    openUrl(`https://x.com/intent/post?text=${encodeURIComponent(`${shareCopy}\n${shareUrl}`)}`);
  }

  async function saveOrSharePng() {
    if (!cardRef.current) return;
    setBusy(true);
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 3, cacheBust: true });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], `snapperp-${activeTrade.symbol.toLowerCase()}-receipt.png`, {
        type: "image/png",
      });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${shareCopy}\n${shareUrl}` });
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `snapperp-${activeTrade.symbol.toLowerCase()}-receipt.png`;
        a.click();
        toast.success("Receipt PNG downloaded!");
      }
    } catch (e: unknown) {
      if ((e as { name?: string })?.name !== "AbortError") {
        toast.error("Couldn't render receipt image");
      }
    } finally {
      setBusy(false);
    }
  }

  function copyLink() {
    navigator.clipboard
      ?.writeText(shareUrl)
      .then(() => toast.success(`Copied permalink (${activeTrade.id})!`))
      .catch(() => toast(shareUrl));
  }

  const openUrl = (u: string) => window.open(u, "_blank", "noopener,noreferrer");

  return (
    <div className="min-h-full bg-ink rounded-none lg:rounded-[30px] lg:border-[2.5px] lg:border-ink px-4 sm:px-5 pt-4 pb-28 lg:pb-6 flex flex-col gap-3.5 text-white">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {sharedSnap && (
            <button
              onClick={onClearSharedSnap}
              className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25"
              title="Back to my receipts"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="font-display font-bold text-[19px] text-lemon">
            {sharedSnap
              ? `${handle}'s Snap`
              : mode === "LIVE"
                ? "Real Money Receipts"
                : "Practice Receipts"}
          </div>
        </div>
        {!sharedSnap && (
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-aqua border border-aqua/40">
              {winRate}% WR
            </span>
            <span
              className={`px-2 py-0.5 rounded-full border ${
                totalNet >= 0
                  ? "bg-long/20 text-long border-long/50"
                  : "bg-short/20 text-short border-short/50"
              }`}
            >
              {fmtPnl(totalNet)}
            </span>
          </div>
        )}
      </div>

      {/* Shareable Sticker Receipt Card */}
      <div
        ref={cardRef}
        className="bg-ground text-ink rounded-[30px] border-[2.5px] border-black p-5 flex flex-col items-center gap-2.5"
        style={{ boxShadow: "6px 6px 0 #97FCE4" }}
      >
        <div className="relative w-full h-[152px] rounded-[22px] border-2 border-black overflow-hidden">
          <TealScene cx={0.5} cy={0.55} rings={7} />
          <div className="absolute inset-x-0 -bottom-2 flex justify-center">
            <HoodieTed
              pose={isWin ? "win" : "zen"}
              size={116}
              label={isWin ? "Ted celebrating" : "Ted keeping calm"}
            />
          </div>
          {isWin && activeTrade.rMultiple >= 1.5 && (
            <div className="absolute left-3 bottom-3 bob">
              <Pip size={38} />
            </div>
          )}
          {activeTrade.mode === "LIVE" && activeTrade.txHash && (
            <div
              role="img"
              aria-label="Verified on-chain"
              className="absolute left-3 top-3 w-[60px] h-[60px] rounded-full border-[2.5px] border-dashed border-[#3DDC97] bg-[#0F3D36] flex flex-col items-center justify-center -rotate-[8deg]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z" fill="#3DDC97" stroke="#16122B" strokeWidth="2" />
                <path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="#16122B" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              <span className="text-[7px] font-black text-[#97FCE4] leading-tight text-center">
                VERIFIED<br />ON-CHAIN
              </span>
            </div>
          )}
          {!isWin && (
            <span className="absolute right-3 top-3 text-[10.5px] font-black bg-white text-[#16122B] border-2 border-[#16122B] rounded-full px-2 py-0.5">
              Stop did its job
            </span>
          )}
        </div>
        <div className="text-[12.5px] font-extrabold text-muted text-center">
          {handle} · {activeTrade.symbol} {activeTrade.side.toLowerCase()} ·{" "}
          {activeTrade.mode === "LIVE"
            ? activeTrade.venue === "lighter"
              ? "Lighter L2 (0% Fee)"
              : "Hyperliquid L1"
            : "Practice Arena"}
        </div>
        <div
          className={`font-display font-bold text-[48px] leading-none ${
            isWin ? "text-long-ink" : "text-short-ink"
          }`}
        >
          {pnlText}
        </div>
        {hasFees && (
          <div className="text-[11px] font-mono font-bold text-muted">
            Net {fmtPnl(activeTrade.pnlUsd)} after ${activeTrade.feeUsd!.toFixed(3)} L1 fees
          </div>
        )}
        <div className="flex items-center gap-2">
          <div className="chip bg-white sticker-sm">
            <Flame /> {streak} streak
          </div>
          <div className="chip bg-ice sticker-sm text-[#5B4A9E]">
            {activeTrade.rMultiple >= 0 ? "+" : ""}
            {activeTrade.rMultiple.toFixed(2)}R
          </div>
        </div>

        <div className="w-full border-t-2 border-dashed border-[#BDB3E6] my-1" />

        <div className="w-full grid grid-cols-2 gap-2">
          {[
            ["Entry Fill", fmtPx(activeTrade.entryPx)],
            ["Exit Fill", fmtPx(activeTrade.exitPx || activeTrade.entryPx)],
            ["Size", `${activeTrade.size} ${activeTrade.symbol}`],
            ["Outcome", (activeTrade.reason || activeTrade.status).replace("_", " ")],
          ].map(([k, v]) => (
            <div key={k} className="bg-white rounded-[14px] px-3 py-2 border border-ink/15">
              <div className="stat-label text-muted">{k}</div>
              <div className="font-display font-semibold text-sm truncate">{v}</div>
            </div>
          ))}
        </div>

        <div className="w-full flex justify-between items-center mt-1">
          <div>
            <div className="font-display font-bold text-base leading-none">SnapPerp</div>
            <div className="text-[10px] font-extrabold text-muted font-mono">
              snapperp.tech · #{activeTrade.id.slice(-6)}
            </div>
          </div>
          <div className="bg-lemon rounded-[10px] px-2.5 py-1.5 font-extrabold text-[12px] border-2 border-ink">
            code: {refCode}
          </div>
        </div>
      </div>

      {/* Viral Share Buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={() => void postOnXWithImage()}
          disabled={busy}
          className="h-[46px] rounded-[18px] bg-lemon text-ink border-[2.5px] border-black font-extrabold text-sm press"
          style={{ boxShadow: "3px 3px 0 #97FCE4" }}
        >
          {busy ? "Copying…" : "Post on X"}
        </button>
        <button
          onClick={() =>
            openUrl(
              `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareCopy)}`
            )
          }
          className="h-[46px] rounded-[18px] bg-aqua text-ink border-[2.5px] border-black font-extrabold text-sm press"
          style={{ boxShadow: "3px 3px 0 #FFE45C" }}
        >
          Telegram
        </button>
        <button
          onClick={() =>
            openUrl(
              `https://farcaster.xyz/~/compose?text=${encodeURIComponent(shareCopy)}&embeds[]=${encodeURIComponent(shareUrl)}`
            )
          }
          className="h-[46px] rounded-[18px] bg-lilac text-ink border-[2.5px] border-black font-extrabold text-sm press"
          style={{ boxShadow: "3px 3px 0 #97FCE4" }}
        >
          Farcaster
        </button>
      </div>

      <div className="flex gap-2">
        <button
          onClick={saveOrSharePng}
          disabled={busy}
          className="flex-1 h-[46px] rounded-[18px] border-2 border-lemon text-lemon bg-transparent font-display font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-lemon/10"
        >
          <Download className="w-4 h-4" />
          {busy ? "Drawing…" : "Save / Share PNG"}
        </button>
        <button
          onClick={copyLink}
          className="h-[46px] px-4 rounded-[18px] border-2 border-aqua text-aqua bg-transparent font-extrabold text-xs inline-flex items-center justify-center gap-1.5 hover:bg-aqua/10"
        >
          <Copy className="w-4 h-4" /> Permalink
        </button>
      </div>

      {!sharedSnap && scopedTrades.length > 1 && (
        <div className="pt-0.5">
          <div className="text-xs font-extrabold text-[#C9C2E8] mb-2">Pick another receipt</div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {scopedTrades.slice(0, 12).map((t) => {
              const selected = t.id === activeTrade.id;
              const pVal = t.mode === "LIVE" && (t.feeUsd || 0) > 0 ? (t.grossPnlUsd ?? t.pnlUsd) : t.pnlUsd;
              const green = pVal >= 0;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`shrink-0 px-3 py-2 rounded-2xl border-2 text-xs font-extrabold flex items-center gap-1.5 transition-transform active:scale-95 ${
                    selected
                      ? "bg-lemon text-ink border-black"
                      : "bg-white/10 text-white border-white/20"
                  }`}
                >
                  <span>{t.symbol}</span>
                  <span className={selected ? "text-ink" : green ? "text-long" : "text-short"}>
                    {fmtPnl(pVal)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
