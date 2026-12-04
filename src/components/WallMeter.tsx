// 3-DEX Order-Book Tug-of-War: Binance + Hyperliquid + Lighter live bid/ask split

export default function WallMeter({
  compositeWallPct,
  bnImbPct,
  hlImbPct,
  ltImbPct,
  hasBinance,
}: {
  compositeWallPct: number;
  bnImbPct: number;
  hlImbPct: number;
  ltImbPct: number;
  hasBinance?: boolean;
}) {
  // compositeWallPct is in [-100, +100] -> convert to bidPct in [5, 95]
  const bidPct = Math.max(5, Math.min(95, Math.round(50 + compositeWallPct / 2)));
  const askPct = 100 - bidPct;

  const venues = [
    ...(hasBinance !== false ? [{ key: "bn", label: "Binance", val: bnImbPct, color: "#146B4C" }] : []),
    { key: "hl", label: "Hyperliquid", val: hlImbPct, color: "#3DDC97" },
    { key: "lt", label: "Lighter", val: ltImbPct, color: "#97FCE4" },
  ];

  // Positive bid weight share across venues for multi-tone mint bar
  const weights = venues.map((v) => Math.max(15, 50 + v.val / 2));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;

  return (
    <div>
      <div className="flex justify-between items-center text-[11.5px] font-extrabold text-muted mb-1.5">
        <span className="text-long-ink">Bids {bidPct}%</span>
        <span className="text-muted">{venues.length}-DEX tug-of-war</span>
        <span className="text-short-ink">Asks {askPct}%</span>
      </div>

      <div
        className="flex h-4 rounded-full overflow-hidden border-2 border-ink bg-short relative"
        role="img"
        aria-label={`Bids ${bidPct} percent, asks ${askPct} percent`}
      >
        {venues.map((v, idx) => (
          <div
            key={v.key}
            style={{
              width: `${(bidPct * weights[idx]) / totalW}%`,
              background: v.color,
              transition: "width 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        ))}
        {/* Center balance tick */}
        <div className="absolute left-1/2 top-0 bottom-0 w-[2px] bg-ink/45 -translate-x-1/2 pointer-events-none" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-extrabold text-muted mt-1.5">
        {venues.map((v) => {
          const sign = v.val >= 0 ? "+" : "";
          return (
            <span key={v.key} className="inline-flex items-center gap-1">
              <span
                className="w-2.5 h-2.5 rounded-full border border-ink inline-block"
                style={{ background: v.color }}
              />
              <span>{v.label}</span>
              <span className={v.val >= 0 ? "text-long-ink font-mono text-[10px]" : "text-short-ink font-mono text-[10px]"}>
                {sign}
                {Math.round(v.val)}%
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
