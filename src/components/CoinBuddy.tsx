// Tiny coin mascots: every market gets a round "buddy" in its category colour with a face.
// Hand-drawn SVG so the deck feels like a sticker sheet, not a ticker list.
const CAT: Record<string, { fill: string; rim: string }> = {
  crypto: { fill: "#97FCE4", rim: "#3DDC97" },
  metals: { fill: "#FFE45C", rim: "#E8B931" },
  stocks: { fill: "#D2F4FF", rim: "#8FD3F0" },
};

export default function CoinBuddy({
  symbol,
  category = "crypto",
  mood = "idle",
  size = 46,
}: {
  symbol: string;
  category?: string;
  mood?: "idle" | "happy" | "worried" | "sleepy";
  size?: number;
}) {
  const c = CAT[category] ?? CAT.crypto;
  const label = symbol.length > 4 ? symbol.slice(0, 4) : symbol;
  const fs = label.length >= 4 ? 9.5 : label.length === 3 ? 11 : 13;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-label={`${symbol} buddy`} role="img" className="shrink-0">
      <circle cx="24" cy="25.5" r="20" fill={c.rim} stroke="#16122B" strokeWidth="2.2" />
      <circle cx="24" cy="24" r="16.5" fill={c.fill} stroke="#16122B" strokeWidth="1.6" />
      <path d="M13.5 17a12 12 0 0 1 8-6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".85" />
      <text x="24" y="21.5" textAnchor="middle" fontFamily="Fredoka, ui-rounded, sans-serif" fontWeight="700" fontSize={fs} fill="#16122B">
        {label}
      </text>
      {mood === "sleepy" ? (
        <path d="M17.5 28.5q1.6 1.2 3.2 0M27.3 28.5q1.6 1.2 3.2 0" stroke="#16122B" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <circle cx="19" cy="28.3" r="1.7" fill="#16122B" />
          <circle cx="29" cy="28.3" r="1.7" fill="#16122B" />
        </>
      )}
      {mood === "happy" && <path d="M21.4 31.3q2.6 2.4 5.2 0" stroke="#16122B" strokeWidth="1.6" fill="none" strokeLinecap="round" />}
      {mood === "worried" && <path d="M21.6 32.6q2.4-1.8 4.8 0" stroke="#16122B" strokeWidth="1.6" fill="none" strokeLinecap="round" />}
      {(mood === "idle" || mood === "sleepy") && <path d="M22.4 31.8h3.2" stroke="#16122B" strokeWidth="1.6" strokeLinecap="round" />}
      <circle cx="15.5" cy="30.5" r="2" fill="#F2A7A0" opacity=".85" />
      <circle cx="32.5" cy="30.5" r="2" fill="#F2A7A0" opacity=".85" />
    </svg>
  );
}
