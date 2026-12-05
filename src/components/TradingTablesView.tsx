import { Fragment, useState } from "react";
import { Share2, Trophy, Activity, Layers, ArrowUpRight, RefreshCw, CheckCircle2, CandlestickChart } from "lucide-react";
import type { AssetCategory, MacroRegimeSnapshot, MarketWallSnapshot } from "../lib/wall-scanner";
import type { DbSnapRecord, LeaderboardResponse } from "../lib/api";
import type { LiveHlFill, LiveHlLifetimeStats } from "../lib/hyperliquid";
import CandleChart from "./CandleChart";
import { Flame, fmtPx, fmtPnl, shortAddr } from "./Bits";

type TableTab = "scanner" | "snaps" | "hlfills" | "leaderboard";

const APP_ORIGIN =
  (import.meta.env.VITE_APP_URL as string | undefined) ||
  (typeof window !== "undefined" ? window.location.origin : "https://snapperp.tech");

function timeAgo(ts: number): string {
  const sec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h`;
  return `${Math.floor(sec / 86400)}d`;
}

export default function TradingTablesView({
  mode,
  macro,
  markets,
  selectedSymbol,
  myOpenSnaps,
  myClosedSnaps,
  hlFills,
  hlLifetime,
  recentGlobalSnaps,
  leaderboard,
  userRefCode,
  onSelectCoin,
  onOpenReceipt,
  onRefreshTables,
  compact = false,
}: {
  mode: "PAPER" | "LIVE";
  macro?: MacroRegimeSnapshot;
  markets: MarketWallSnapshot[];
  selectedSymbol: string;
  myOpenSnaps: DbSnapRecord[];
  myClosedSnaps: DbSnapRecord[];
  hlFills: LiveHlFill[];
  hlLifetime: LiveHlLifetimeStats | null;
  recentGlobalSnaps: DbSnapRecord[];
  leaderboard: LeaderboardResponse | null;
  userRefCode: string;
  onSelectCoin: (symbol: string) => void;
  onOpenReceipt: (snap: DbSnapRecord) => void;
  onRefreshTables: () => void;
  compact?: boolean;
}) {
  const [subTab, setSubTab] = useState<TableTab>("scanner");
  const [snapFilter, setSnapFilter] = useState<"ALL" | "OPEN" | "WINS">("ALL");
  const [catFilter, setCatFilter] = useState<"all" | AssetCategory>("all");
  const [chartSnapId, setChartSnapId] = useState<string | null>(null);
  const [hlView, setHlView] = useState<"trades" | "fills">("trades");

  const visibleMarkets =
    catFilter === "all" ? markets : markets.filter((m) => m.category === catFilter);
  const marketBySym = new Map(markets.map((m) => [m.symbol, m]));

  // Strict dataset isolation: Practice Mode ONLY sees PAPER snaps; Real Mode ONLY sees LIVE snaps!
  const allMySnaps = [...myOpenSnaps, ...myClosedSnaps].filter((s) => s.mode === mode);
  const filteredMySnaps = allMySnaps.filter((s) => {
    if (snapFilter === "OPEN") return s.status === "OPEN";
    if (snapFilter === "WINS") return s.status === "CLOSED" && s.pnlUsd > 0;
    return true;
  });

  function shareSnapOnX(s: DbSnapRecord) {
    const pnlPart =
      s.status === "CLOSED"
        ? `${s.pnlUsd >= 0 ? "+" : "-"}$${Math.abs(s.pnlUsd).toFixed(2)} (${s.rMultiple >= 0 ? "+" : ""}${s.rMultiple.toFixed(2)}R)`
        : `LIVE @ ${fmtPx(s.entryPx)}`;
    const text = `Just snapped ${s.side} ${s.symbol}-PERP · ${pnlPart} on SnapPerp 🧸⚡`;
    const link = `${APP_ORIGIN}/?snap=${encodeURIComponent(s.id)}&ref=${encodeURIComponent(userRefCode)}`;
    window.open(
      `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  return (
    <div className={compact ? "flex flex-col gap-3" : "px-4 sm:px-5 pb-28 flex flex-col gap-3"}>
      {/* Table Mode Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 bg-card p-1 rounded-[18px] border-2 border-ink shadow-[3px_3px_0_rgb(var(--c-shadow))] overflow-x-auto no-scrollbar">
          {[
            { id: "scanner" as const, label: "Wall Matrix", icon: <Layers className="w-3.5 h-3.5" /> },
            {
              id: "snaps" as const,
              label: mode === "LIVE" ? `Real Snaps (${allMySnaps.length})` : `Practice Snaps (${allMySnaps.length})`,
              icon: <Activity className="w-3.5 h-3.5" />,
            },
            ...(mode === "LIVE"
              ? [
                  {
                    id: "hlfills" as const,
                    label: `Lifetime PnL (${hlLifetime?.closedTradesCount ?? hlFills.length})`,
                    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                  },
                ]
              : []),
            {
              id: "leaderboard" as const,
              label: mode === "LIVE" ? "Live Leaders" : "Practice Leaders",
              icon: <Trophy className="w-3.5 h-3.5" />,
            },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-[13px] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                subTab === t.id ? "bg-lemon text-ink border-2 border-ink" : "text-muted hover:text-ink"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <button
          onClick={onRefreshTables}
          title="Refresh tables"
          className="w-9 h-9 rounded-full bg-card sticker-sm press flex items-center justify-center shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* TAB 1: LIVE 5-PILLAR QUANT MATRIX TABLE (CRYPTO + GOLD + STOCKS) */}
      {subTab === "scanner" && (
        <div className="bg-card rounded-[22px] sticker overflow-hidden">
          {/* 5-Pillar Macro + Category Filter Header */}
          <div className="px-3 py-2 bg-ground border-b-2 border-ink flex items-center justify-between gap-2 flex-wrap text-[11px] font-extrabold">
            <div className="flex gap-1">
              {(
                [
                  { id: "all", label: `All (${markets.length})` },
                  { id: "crypto", label: "Crypto" },
                  { id: "metals", label: "Gold/Silver" },
                  { id: "stocks", label: "US Stocks" },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCatFilter(c.id)}
                  className={`px-2 py-0.5 rounded-full border border-ink text-[10.5px] ${
                    catFilter === c.id ? "bg-lemon text-ink" : "bg-card text-muted"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {macro && (
              <div className="flex items-center gap-1.5 text-[10.5px] font-mono">
                <span className="px-2 py-0.5 rounded-full bg-card border border-ink/30">
                  F&amp;G {macro.fearGreed.value} ({macro.fearGreed.label})
                </span>
                <span className="px-2 py-0.5 rounded-full bg-aqua border border-ink text-ink font-sans font-black">
                  {macro.sessionRegime}
                </span>
              </div>
            )}
          </div>

          <div className="overflow-x-auto max-h-[360px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-lilac border-b-2 border-ink text-[10.5px] uppercase tracking-wider text-ink sticky top-0 z-10">
                  <th className="py-2 px-3 font-black">Asset</th>
                  <th className="py-2 px-2 font-black">Price / 24h</th>
                  <th className="py-2 px-2 font-black">5P Score</th>
                  <th className="py-2 px-2 font-black hidden sm:table-cell">5V Wall / RSI</th>
                  <th className="py-2 px-2 font-black hidden sm:table-cell">Verdict</th>
                  <th className="py-2 px-3 font-black text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleMarkets.map((m) => {
                  const selected = m.symbol === selectedSymbol;
                  const isLong = m.side === "LONG";
                  const sc = m.pillarScore ?? m.compositeWallPct;
                  const isAPlus = (m.verdict || "").startsWith("★");
                  return (
                    <tr
                      key={m.symbol}
                      onClick={() => onSelectCoin(m.symbol)}
                      className={`border-b border-ink/10 cursor-pointer transition-colors ${
                        selected ? "bg-aqua/35" : "hover:bg-ground/70"
                      }`}
                    >
                      <td className="py-2 px-3 font-display font-bold text-sm">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full border border-ink ${
                              m.blocked ? "bg-lemon" : isLong ? "bg-long" : "bg-short"
                            }`}
                          />
                          <span>{m.symbol}</span>
                          {m.category !== "crypto" && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-ground border border-ink/25 uppercase">
                              {m.category === "metals" ? "RWA" : "STK"}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 font-mono">
                        <div className="font-bold">{fmtPx(m.livePx, m.pxDecimals)}</div>
                        <div className={`text-[10.5px] font-extrabold ${m.chg24hPct >= 0 ? "text-long-ink" : "text-short-ink"}`}>
                          {m.chg24hPct >= 0 ? "+" : ""}
                          {m.chg24hPct.toFixed(1)}%
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <span
                          className={`inline-block font-mono font-bold text-[11px] px-2 py-0.5 rounded-full border border-ink ${
                            m.blocked
                              ? "bg-lemon text-ink"
                              : isLong
                                ? "bg-long-tint text-long-ink"
                                : "bg-short-tint text-short-ink"
                          }`}
                        >
                          {sc >= 0 ? "+" : ""}
                          {sc.toFixed(0)}
                        </span>
                        <div className="sm:hidden text-[9.5px] font-black text-muted mt-0.5 whitespace-nowrap">
                          {m.grade === "A+" ? "A+ setup" : m.grade === "B" ? "B setup" : m.grade === "BLOCKED" ? "Blocked" : "No trade"}
                        </div>
                      </td>
                      <td className="py-2 px-2 font-mono text-[10.5px] text-muted hidden sm:table-cell">
                        {m.compositeWallPct >= 0 ? "+" : ""}
                        {Math.round(m.compositeWallPct)}% · RSI {m.rsi1h ?? 50}
                      </td>
                      <td className="py-2 px-2 hidden sm:table-cell">
                        <div
                          className={`font-extrabold text-[11px] ${
                            isAPlus ? "text-long-ink" : m.blocked ? "text-short-ink" : "text-ink"
                          }`}
                        >
                          {m.verdict || m.side}
                        </div>
                        <div className="text-[10px] text-muted font-bold">ATR {m.atr15Pct ?? 0.8}%</div>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCoin(m.symbol);
                          }}
                          className={`px-2.5 py-1 rounded-xl border-2 border-ink font-extrabold text-[11px] press ${
                            selected ? "bg-lemon" : "bg-card"
                          }`}
                        >
                          {selected ? "Active" : "Load"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MY DB-PERSISTED SNAPS TABLE */}
      {subTab === "snaps" && (
        <div className="bg-card rounded-[22px] sticker overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-ground border-b-2 border-ink">
            <div className="flex gap-1.5">
              {(["ALL", "OPEN", "WINS"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setSnapFilter(f)}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border border-ink ${
                    snapFilter === f ? "bg-aqua text-ink" : "bg-card text-muted"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <span className="text-[10.5px] font-extrabold text-muted">
              {mode === "LIVE" ? "Real Money DB Ledger" : "Practice Arena DB"}
            </span>
          </div>

          {filteredMySnaps.length === 0 ? (
            <div className="p-8 text-center text-xs font-extrabold text-muted">
              No snaps here yet — swipe a card to record your first scalp in the database!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-lilac/60 border-b border-ink/20 text-[10.5px] uppercase text-ink">
                    <th className="py-2 px-3 font-black">Snap</th>
                    <th className="py-2 px-2 font-black">Entry → Exit</th>
                    <th className="py-2 px-2 font-black">PnL / R</th>
                    <th className="py-2 px-3 font-black text-right">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMySnaps.map((s) => {
                    const isOpen = s.status === "OPEN";
                    const green = s.pnlUsd >= 0;
                    const chartOpen = chartSnapId === s.id;
                    const mkt = marketBySym.get(s.symbol);
                    return (
                      <Fragment key={s.id}>
                        <tr className="border-b border-ink/10 hover:bg-ground/50">
                          <td className="py-2.5 px-3">
                            <div className="font-display font-bold text-sm flex items-center gap-1.5">
                              {s.symbol}
                              <span
                                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full border border-ink ${
                                  s.side === "LONG" ? "bg-long-tint text-long-ink" : "bg-short-tint text-short-ink"
                                }`}
                              >
                                {s.side}
                              </span>
                            </div>
                            <div className="text-[10px] font-bold text-muted">
                              {s.mode} · {timeAgo(s.closedAt || s.openedAt)} ago
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-mono text-[11px]">
                            <div>{fmtPx(s.entryPx)}</div>
                            <div className="text-muted">
                              {isOpen ? `TP ${fmtPx(s.tpPx)}` : `→ ${fmtPx(s.exitPx || s.entryPx)}`}
                            </div>
                          </td>
                          <td className="py-2.5 px-2">
                            {isOpen ? (
                              <span className="px-2 py-0.5 rounded-full bg-lemon border border-ink text-[10.5px] font-extrabold">
                                OPEN
                              </span>
                            ) : (
                              <div>
                                <div className={`font-display font-bold text-sm ${green ? "text-long-ink" : "text-short-ink"}`}>
                                  {fmtPnl(s.mode === "LIVE" && (s.feeUsd || 0) > 0 ? (s.grossPnlUsd ?? s.pnlUsd) : s.pnlUsd)}
                                </div>
                                <div className="text-[10px] font-mono text-muted">
                                  {s.rMultiple >= 0 ? "+" : ""}
                                  {s.rMultiple.toFixed(2)}R
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => setChartSnapId(chartOpen ? null : s.id)}
                                title="View live TradingView chart for this snap"
                                className={`px-2 py-1 rounded-xl border-2 border-ink font-extrabold text-[11px] press ${
                                  chartOpen ? "bg-aqua" : "bg-card"
                                }`}
                              >
                                <CandlestickChart className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => shareSnapOnX(s)}
                                title="Share on X"
                                className="px-2 py-1 rounded-xl bg-lemon border-2 border-ink font-extrabold text-[11px] press inline-flex items-center gap-1"
                              >
                                <Share2 className="w-3 h-3" /> X
                              </button>
                              {!isOpen && (
                                <button
                                  onClick={() => onOpenReceipt(s)}
                                  title="Open receipt card"
                                  className="px-2 py-1 rounded-xl bg-aqua border-2 border-ink font-extrabold text-[11px] press"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {chartOpen && (
                          <tr className="bg-ground/70 border-b-2 border-ink/20">
                            <td colSpan={4} className="p-2.5">
                              <CandleChart
                                symbol={s.symbol}
                                pxDecimals={mkt?.pxDecimals ?? 2}
                                livePx={mkt?.livePx}
                                entryPx={s.entryPx}
                                slPx={s.slPx}
                                tpPx={s.tpPx}
                                side={s.side}
                                compact
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2B: VERIFIED ON-CHAIN LIFETIME PNL & TRADE RECORDS (REAL MODE ONLY) */}
      {subTab === "hlfills" && mode === "LIVE" && (
        <div className="flex flex-col gap-2.5">
          {hlLifetime && (
            <div className="bg-card rounded-[22px] sticker p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-display font-bold text-sm">⚡ Lifetime On-Chain Hyperliquid PnL</span>
                <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-aqua border border-ink">
                  {hlLifetime.winRatePct}% WR · {hlLifetime.closedTradesCount} trades · $
                  {Math.round(hlLifetime.lifetimeVolumeUsd).toLocaleString()} vol
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center">
                <div className="bg-long-tint/60 rounded-xl py-1.5 px-2 border border-ink/20">
                  <div className="text-[10px] font-extrabold text-muted">Gross Trading PnL</div>
                  <div
                    className={`font-display font-bold text-sm ${
                      hlLifetime.lifetimeGrossPnl >= 0 ? "text-long-ink" : "text-short-ink"
                    }`}
                  >
                    {fmtPnl(hlLifetime.lifetimeGrossPnl)}
                  </div>
                </div>
                <div className="bg-short-tint/60 rounded-xl py-1.5 px-2 border border-ink/20">
                  <div className="text-[10px] font-extrabold text-muted">HL Fees Paid</div>
                  <div className="font-display font-bold text-sm text-short-ink">
                    -${hlLifetime.lifetimeFees.toFixed(3)}
                  </div>
                </div>
                <div className="bg-ground rounded-xl py-1.5 px-2 border border-ink/20">
                  <div className="text-[10px] font-extrabold text-muted">Net After Fees</div>
                  <div
                    className={`font-display font-bold text-sm ${
                      hlLifetime.lifetimeNetPnl >= 0 ? "text-long-ink" : "text-short-ink"
                    }`}
                  >
                    {fmtPnl(hlLifetime.lifetimeNetPnl)}
                  </div>
                </div>
                <div className="bg-lemon/70 rounded-xl py-1.5 px-2 border border-ink/20">
                  <div className="text-[10px] font-extrabold text-muted">Best Single Scalp</div>
                  <div className="font-display font-bold text-sm text-long-ink truncate">
                    {hlLifetime.bestTrade
                      ? `${hlLifetime.bestTrade.coin} ${fmtPnl(hlLifetime.bestTrade.grossPnl)}`
                      : "—"}
                  </div>
                </div>
              </div>
              {hlLifetime.lifetimeFees > 0.05 && (
                <div className="text-[10.5px] font-extrabold text-long-ink bg-long-tint/40 rounded-xl px-2.5 py-1.5 border border-ink/15">
                  Tip: You paid <strong>${hlLifetime.lifetimeFees.toFixed(2)}</strong> in Hyperliquid taker fees. On{" "}
                  <strong>Lighter L2 (0.00% fee)</strong>, you keep 100% of your Gross Profit!
                </div>
              )}
            </div>
          )}

          <div className="bg-card rounded-[22px] sticker overflow-hidden">
            <div className="px-3 py-2 bg-aqua border-b-2 border-ink flex items-center justify-between gap-2">
              <div className="flex gap-1">
                <button
                  onClick={() => setHlView("trades")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-black border border-ink ${
                    hlView === "trades" ? "bg-lemon text-ink" : "bg-card text-muted"
                  }`}
                >
                  Completed Trades ({hlLifetime?.completedTrades.length ?? 0})
                </button>
                <button
                  onClick={() => setHlView("fills")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-black border border-ink ${
                    hlView === "fills" ? "bg-lemon text-ink" : "bg-card text-muted"
                  }`}
                >
                  Raw Fills ({hlFills.length})
                </button>
              </div>
              <span className="text-[10.5px] font-extrabold hidden sm:inline">100% On-Chain Verified</span>
            </div>

            {hlFills.length === 0 ? (
              <div className="p-8 text-center text-xs font-extrabold text-muted">
                Connect your wallet to stream your lifetime on-chain Hyperliquid trades &amp; PnL!
              </div>
            ) : hlView === "trades" ? (
              <div className="overflow-x-auto max-h-[320px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-ground border-b border-ink/20 text-[10.5px] uppercase text-muted">
                      <th className="py-2 px-3 font-black">Trade</th>
                      <th className="py-2 px-2 font-black">Size @ Exit</th>
                      <th className="py-2 px-2 font-black">Gross / Net</th>
                      <th className="py-2 px-3 font-black text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(hlLifetime?.completedTrades || []).map((t) => {
                      const green = t.grossPnl >= 0;
                      const shareTxt = `${t.coin} ${t.side} scalp on SnapPerp · ${fmtPnl(t.grossPnl)} (${t.size} ${t.coin} @ $${t.exitPx}) 🧸⚡`;
                      const shareLink = `${APP_ORIGIN}/?ref=${encodeURIComponent(userRefCode)}`;
                      return (
                        <tr key={t.id} className="border-b border-ink/10 hover:bg-ground/50">
                          <td className="py-2 px-3">
                            <div className="font-display font-bold text-sm flex items-center gap-1.5">
                              {t.coin}
                              <span
                                className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full border border-ink ${
                                  t.side === "LONG" ? "bg-long-tint text-long-ink" : "bg-short-tint text-short-ink"
                                }`}
                              >
                                {t.side}
                              </span>
                            </div>
                            <div className="text-[10px] font-bold text-muted">{timeAgo(t.time)} ago</div>
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px]">
                            <div>
                              {t.size} @ {fmtPx(t.exitPx)}
                            </div>
                            <div className="text-[10px] text-muted">${t.notionalUsd.toFixed(2)} ntl</div>
                          </td>
                          <td className="py-2 px-2">
                            <div className={`font-display font-bold text-sm ${green ? "text-long-ink" : "text-short-ink"}`}>
                              {fmtPnl(t.grossPnl)}
                            </div>
                            <div className="text-[10px] font-mono text-muted">
                              net {fmtPnl(t.netPnl)}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              onClick={() =>
                                window.open(
                                  `https://x.com/intent/post?text=${encodeURIComponent(shareTxt)}&url=${encodeURIComponent(shareLink)}`,
                                  "_blank",
                                  "noopener,noreferrer"
                                )
                              }
                              className="px-2 py-1 rounded-xl bg-lemon border-2 border-ink font-extrabold text-[10.5px] press inline-flex items-center gap-1"
                            >
                              <Share2 className="w-3 h-3" /> X
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[320px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-ground border-b border-ink/20 text-[10.5px] uppercase text-muted">
                      <th className="py-2 px-3 font-black">Fill</th>
                      <th className="py-2 px-2 font-black">Size @ Px</th>
                      <th className="py-2 px-2 font-black">Gross PnL</th>
                      <th className="py-2 px-3 font-black text-right">Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hlFills.slice(0, 40).map((f, i) => {
                      const hasClosed = Math.abs(f.closedPnl) > 0;
                      const green = f.closedPnl >= 0;
                      return (
                        <tr key={`${f.hash}-${i}`} className="border-b border-ink/10 hover:bg-ground/50">
                          <td className="py-2 px-3">
                            <div className="font-display font-bold text-sm">{f.coin}</div>
                            <div className="text-[10px] font-bold text-muted">
                              {f.dir} · {timeAgo(f.time)} ago
                            </div>
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px]">
                            <div>
                              {f.sz} @ {fmtPx(f.px)}
                            </div>
                            <div className="text-[10px] text-muted">${(f.sz * f.px).toFixed(2)} ntl</div>
                          </td>
                          <td className="py-2 px-2">
                            {hasClosed ? (
                              <span className={`font-display font-bold text-sm ${green ? "text-long-ink" : "text-short-ink"}`}>
                                {fmtPnl(f.closedPnl)}
                              </span>
                            ) : (
                              <span className="text-[10.5px] font-extrabold text-muted">Opened</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[11px] text-muted">
                            -${(f.fee + f.builderFee).toFixed(4)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL SQLITE LEADERBOARD + LIVE COMMUNITY TAPE */}
      {subTab === "leaderboard" && (
        <div className="flex flex-col gap-3">
          {leaderboard && (
            <div className="grid grid-cols-4 gap-2">
              {[
                ["Traders", String(leaderboard.platform.totalTraders)],
                ["Snaps", String(leaderboard.platform.totalSnaps)],
                ["Volume", `$${Math.round(leaderboard.platform.totalVolumeUsd).toLocaleString()}`],
                ["Wins", String(leaderboard.platform.totalWins)],
              ].map(([k, v]) => (
                <div key={k} className="bg-card rounded-2xl border-2 border-ink px-2.5 py-2 text-center shadow-[2px_2px_0_rgb(var(--c-shadow))]">
                  <div className="text-[10px] font-extrabold text-muted">{k}</div>
                  <div className="font-display font-bold text-sm">{v}</div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-card rounded-[22px] sticker overflow-hidden">
            <div className="px-3.5 py-2 bg-lemon border-b-2 border-ink font-display font-bold text-sm flex items-center justify-between">
              <span>🏆 Top SnapPerp Scalpers</span>
              <span className="text-[11px] font-extrabold">Live DB Rankings</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-ground border-b border-ink/20 text-[10.5px] uppercase text-muted">
                    <th className="py-2 px-3 font-black">#</th>
                    <th className="py-2 px-2 font-black">Trader</th>
                    <th className="py-2 px-2 font-black">XP / Streak</th>
                    <th className="py-2 px-2 font-black">WR</th>
                    <th className="py-2 px-3 font-black text-right">Net PnL</th>
                  </tr>
                </thead>
                <tbody>
                  {(leaderboard?.traders || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-muted font-extrabold">
                        Take the first scalp to claim #1 on the leaderboard!
                      </td>
                    </tr>
                  ) : (
                    (leaderboard?.traders || []).map((t) => (
                      <tr key={t.id} className="border-b border-ink/10 hover:bg-ground/60">
                        <td className="py-2 px-3 font-display font-bold">
                          {t.rank === 1 ? "🥇" : t.rank === 2 ? "🥈" : t.rank === 3 ? "🥉" : `#${t.rank}`}
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-extrabold">{t.handle}</div>
                          <div className="text-[10px] font-mono text-muted">
                            {t.walletAddress ? shortAddr(t.walletAddress) : "Practice Cub"} · {t.snapsCount} snaps
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-mono font-bold text-[11px]">{t.xp.toLocaleString()} XP</div>
                          <div className="inline-flex items-center gap-0.5 text-[10.5px] font-extrabold text-muted">
                            <Flame s={12} /> {t.bestStreak} best
                          </div>
                        </td>
                        <td className="py-2 px-2 font-mono font-bold">{t.winRatePct}%</td>
                        <td
                          className={`py-2 px-3 text-right font-display font-bold ${
                            t.totalPnlUsd >= 0 ? "text-long-ink" : "text-short-ink"
                          }`}
                        >
                          {t.totalPnlUsd >= 0 ? "+" : "-"}${Math.abs(t.totalPnlUsd).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live Global Snap Feed */}
          {recentGlobalSnaps.length > 0 && (
            <div className="bg-card rounded-[22px] sticker p-3">
              <div className="font-display font-bold text-sm mb-2">⚡ Live Community Snap Tape</div>
              <div className="flex flex-col gap-1.5 max-h-[200px] overflow-y-auto">
                {recentGlobalSnaps.slice(0, 12).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 bg-ground rounded-xl px-2.5 py-1.5 text-[11.5px] font-extrabold border border-ink/15"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className="text-ink truncate">{s.handle || "Trader"}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] border border-ink ${
                          s.side === "LONG" ? "bg-long-tint text-long-ink" : "bg-short-tint text-short-ink"
                        }`}
                      >
                        {s.side} {s.symbol}
                      </span>
                    </div>
                    <div className="shrink-0 flex items-center gap-2">
                      {s.status === "CLOSED" ? (
                        <span className={s.pnlUsd >= 0 ? "text-long-ink font-mono" : "text-short-ink font-mono"}>
                          {s.pnlUsd >= 0 ? "+" : "-"}${Math.abs(s.pnlUsd).toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-muted font-mono">OPEN</span>
                      )}
                      <span className="text-[10px] text-muted">{timeAgo(s.closedAt || s.openedAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
