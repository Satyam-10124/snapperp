import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { Copy, Download } from "lucide-react";
import type { ClosedScalpRecord } from "../lib/paper-engine";
import Teddy from "./Teddy";
import { Flame, fmtPx } from "./Bits";

const APP_ORIGIN =
  (import.meta.env.VITE_APP_URL as string | undefined) ||
  (typeof window !== "undefined" ? window.location.origin : "https://snapperp.tech");

export default function WinsStudioView({
  closedTrades,
  streak,
  walletAddress,
  onFindWall,
}: {
  closedTrades: ClosedScalpRecord[];
  streak: number;
  walletAddress: string | null;
  onFindWall: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const wins = closedTrades.filter((t) => t.pnlUsd > 0);
  const totalNet = closedTrades.reduce((a, t) => a + t.pnlUsd, 0);
  const winRate = closedTrades.length ? Math.round((wins.length / closedTrades.length) * 100) : 0;

  const activeTrade =
    closedTrades.find((t) => t.id === selectedId) || wins[0] || closedTrades[0] || null;

  const refCode = walletAddress ? walletAddress.slice(2, 8).toUpperCase() : "SNAPPERP";
  const shareUrl = `${APP_ORIGIN}/?ref=${refCode}`;

  if (!activeTrade) {
    return (
      <div className="px-5 pt-14 pb-28 flex flex-col items-center gap-4 text-center">
        <div className="w-32 h-32 rounded-full bg-lilac border-[2.5px] border-ink flex items-center justify-center animate-float">
          <Teddy size={102} mood="happy" />
        </div>
        <div className="font-display font-bold text-2xl">No receipts yet</div>
        <p className="text-muted font-bold text-sm m-0 max-w-[270px]">
          Close your first green scalp to mint a cute viral receipt card &amp; earn referral rebates!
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

  const isWin = activeTrade.pnlUsd >= 0;
  const pnlText = `${isWin ? "+" : "-"}$${Math.abs(activeTrade.pnlUsd).toFixed(2)}`;
  const shareCopy = `${activeTrade.symbol} 3-DEX wall scalp · ${pnlText} (${activeTrade.rMultiple >= 0 ? "+" : ""}${activeTrade.rMultiple}R) · ${streak} streak on SnapPerp 🧸⚡`;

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
      .then(() => toast.success(`Copied invite link (${refCode})!`))
      .catch(() => toast(shareUrl));
  }

  const openUrl = (u: string) => window.open(u, "_blank", "noopener,noreferrer");

  return (
    <div className="min-h-screen bg-ink px-4 sm:px-5 pt-4 pb-28 flex flex-col gap-4 text-white">
      <div className="flex items-center justify-between">
        <div className="font-display font-bold text-[20px] text-lemon">Your win receipt</div>
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-aqua border border-aqua/40">
            {winRate}% WR
          </span>
          <span
            className={`px-2.5 py-1 rounded-full border ${
              totalNet >= 0
                ? "bg-long/20 text-long border-long/50"
                : "bg-short/20 text-short border-short/50"
            }`}
          >
            {totalNet >= 0 ? "+" : "-"}${Math.abs(totalNet).toFixed(2)}
          </span>
        </div>
      </div>

      {/* Shareable Sticker Receipt Card */}
      <div
        ref={cardRef}
        className="bg-ground text-ink rounded-[30px] border-[2.5px] border-black p-5 flex flex-col items-center gap-2.5"
        style={{ boxShadow: "6px 6px 0 #97FCE4" }}
      >
        <Teddy size={112} mood={isWin ? (activeTrade.rMultiple >= 1.5 ? "rich" : "happy") : "sad"} />
        <div className="text-[13px] font-extrabold text-muted">
          {activeTrade.symbol} 3-DEX wall scalp · {activeTrade.side.toLowerCase()} ·{" "}
          {activeTrade.mode === "LIVE" ? "Hyperliquid L1" : "Practice"}
        </div>
        <div
          className={`font-display font-bold text-[52px] leading-none ${
            isWin ? "text-long-ink" : "text-short-ink"
          }`}
        >
          {pnlText}
        </div>
        <div className="flex items-center gap-2">
          <div className="chip bg-white sticker-sm">
            <Flame /> {activeTrade.streakAfter || streak} streak
          </div>
          <div className="chip bg-ice sticker-sm text-[#5B4A9E]">
            {activeTrade.rMultiple >= 0 ? "+" : ""}
            {activeTrade.rMultiple.toFixed(2)}R
          </div>
        </div>

        <div className="w-full border-t-2 border-dashed border-[#BDB3E6] my-1.5" />

        <div className="w-full grid grid-cols-2 gap-2">
          {[
            ["Entry", fmtPx(activeTrade.entryPx)],
            ["Exit", fmtPx(activeTrade.exitPx)],
            ["Setup", activeTrade.vibeTag],
            ["Outcome", activeTrade.reason.replace("_", " ")],
          ].map(([k, v]) => (
            <div key={k} className="bg-white rounded-[14px] px-3 py-2 border border-ink/15">
              <div className="stat-label text-muted">{k}</div>
              <div className="font-display font-semibold text-sm truncate">{v}</div>
            </div>
          ))}
        </div>

        <div className="w-full flex justify-between items-center mt-1.5">
          <div>
            <div className="font-display font-bold text-base leading-none">SnapPerp</div>
            <div className="text-[10.5px] font-extrabold text-muted">snapperp.tech</div>
          </div>
          <div className="bg-lemon rounded-[10px] px-2.5 py-1.5 font-extrabold text-[12.5px] border-2 border-ink">
            code: {refCode}
          </div>
        </div>
      </div>

      <p className="text-xs font-bold text-[#C9C2E8] text-center m-0">
        Friends who scalp via your code earn you referral rewards + Hyperliquid rebates.
      </p>

      {/* Viral Share Buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={() =>
            openUrl(
              `https://x.com/intent/post?text=${encodeURIComponent(shareCopy)}&url=${encodeURIComponent(shareUrl)}`
            )
          }
          className="h-[50px] rounded-[18px] bg-lemon text-ink border-[2.5px] border-black font-extrabold text-sm press"
          style={{ boxShadow: "3px 3px 0 #97FCE4" }}
        >
          Post on X
        </button>
        <button
          onClick={() =>
            openUrl(
              `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareCopy)}`
            )
          }
          className="h-[50px] rounded-[18px] bg-aqua text-ink border-[2.5px] border-black font-extrabold text-sm press"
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
          className="h-[50px] rounded-[18px] bg-lilac text-ink border-[2.5px] border-black font-extrabold text-sm press"
          style={{ boxShadow: "3px 3px 0 #97FCE4" }}
        >
          Farcaster
        </button>
      </div>

      <div className="flex gap-2">
        <button
          onClick={saveOrSharePng}
          disabled={busy}
          className="flex-1 h-[50px] rounded-[18px] border-2 border-lemon text-lemon bg-transparent font-display font-bold text-base inline-flex items-center justify-center gap-2 hover:bg-lemon/10"
        >
          <Download className="w-4 h-4" />
          {busy ? "Drawing…" : "Save / Share PNG"}
        </button>
        <button
          onClick={copyLink}
          className="h-[50px] px-4 rounded-[18px] border-2 border-aqua text-aqua bg-transparent font-extrabold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-aqua/10"
        >
          <Copy className="w-4 h-4" /> Link
        </button>
      </div>

      {/* Clickable Trade History Picker */}
      {closedTrades.length > 1 && (
        <div className="pt-1">
          <div className="text-xs font-extrabold text-[#C9C2E8] mb-2">Pick another receipt</div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {closedTrades.slice(0, 12).map((t) => {
              const selected = t.id === activeTrade.id;
              const green = t.pnlUsd >= 0;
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
                    {green ? "+" : "-"}${Math.abs(t.pnlUsd).toFixed(2)}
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
