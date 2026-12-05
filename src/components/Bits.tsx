// Shared neo-cute sticker atoms & formatting helpers

export const Flame = ({ s = 16 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z"
      fill="#F08A4B"
      stroke="#16122B"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const Bolt = ({ s = 20 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="#16122B" />
  </svg>
);

export const Drop = ({ s = 13 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3c3 4 7 5 7 10a7 7 0 0 1-14 0c0-5 4-6 7-10z" fill="#16122B" />
  </svg>
);

export function Stat({
  label,
  value,
  tone = "plain",
}: {
  label: string;
  value: string;
  tone?: "plain" | "stop" | "target";
}) {
  const tones = {
    plain: "bg-ground text-muted",
    stop: "bg-short-tint text-short-ink",
    target: "bg-long-tint text-long-ink",
  };
  return (
    <div className={`stat ${tones[tone]}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value text-ink truncate">{value}</div>
    </div>
  );
}

export function StreakPill({ streak }: { streak: number }) {
  return (
    <div className={`chip sticker-sm ${streak >= 2 ? "bg-lemon" : "bg-card"}`} title={`${streak}-day streak`}>
      <Flame />
      <span className="font-display text-[15px] font-semibold">{streak}</span>
      <span className="text-muted hidden min-[420px]:inline">{streak === 1 ? "day" : "days"}</span>
    </div>
  );
}

export function shortAddr(addr?: string | null): string {
  if (!addr) return "";
  return `${addr.slice(0, 5)}…${addr.slice(-4)}`;
}

export function fmtPx(px: number, decimals?: number): string {
  if (!Number.isFinite(px) || px <= 0) return "$0";
  if (typeof decimals === "number") {
    return `$${px.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  }
  if (px >= 1000) return `$${px.toLocaleString("en-US", { maximumFractionDigits: 1 })}`;
  if (px >= 10) return `$${px.toFixed(3).replace(/0$/, "")}`;
  if (px >= 1) return `$${px.toFixed(3)}`;
  return `$${px.toFixed(4)}`;
}

export function fmtPnl(val: number): string {
  const abs = Math.abs(val);
  const sign = val >= 0 ? "+" : "-";
  if (abs > 0 && abs < 0.25) return `${sign}$${abs.toFixed(3)}`;
  return `${sign}$${abs.toFixed(2)}`;
}
