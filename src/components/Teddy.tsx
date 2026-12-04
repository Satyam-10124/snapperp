// Ted, the original SnapPerp neo-cute mascot bear.
// mood: "idle" | "happy" | "guard" | "hype" | "sad" | "rich"

export type TeddyMood = "idle" | "happy" | "guard" | "hype" | "sad" | "rich";

export default function Teddy({
  size = 44,
  mood = "idle",
  className = "",
}: {
  size?: number;
  mood?: TeddyMood;
  className?: string;
}) {
  const renderEyes = () => {
    if (mood === "happy" || mood === "guard") {
      return (
        <path
          d="M20 31q3-3.5 6 0M38 31q3-3.5 6 0"
          stroke="#16122B"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      );
    }
    if (mood === "hype") {
      return (
        <>
          <path
            d="M23 26.5l1.3 2.8 3 .4-2.2 2 .5 3-2.6-1.4-2.6 1.4.5-3-2.2-2 3-.4z"
            fill="#FFE45C"
            stroke="#16122B"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path
            d="M41 26.5l1.3 2.8 3 .4-2.2 2 .5 3-2.6-1.4-2.6 1.4.5-3-2.2-2 3-.4z"
            fill="#FFE45C"
            stroke="#16122B"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </>
      );
    }
    if (mood === "rich") {
      return (
        <>
          <rect x="15.5" y="26.5" width="14" height="9" rx="3.5" fill="#16122B" stroke="#16122B" strokeWidth="1.5" />
          <rect x="34.5" y="26.5" width="14" height="9" rx="3.5" fill="#16122B" stroke="#16122B" strokeWidth="1.5" />
          <line x1="29.5" y1="30.5" x2="34.5" y2="30.5" stroke="#16122B" strokeWidth="2.2" />
          <line x1="18" y1="29" x2="22" y2="33" stroke="#97FCE4" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="37" y1="29" x2="41" y2="33" stroke="#97FCE4" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    }
    return (
      <>
        <circle cx="23" cy="31" r="3.1" fill="#16122B" />
        <circle cx="41" cy="31" r="3.1" fill="#16122B" />
        <circle cx="24" cy="29.8" r="1.1" fill="#fff" />
        <circle cx="42" cy="29.8" r="1.1" fill="#fff" />
      </>
    );
  };

  const renderMouth = () => {
    if (mood === "sad") {
      return <path d="M28 48.5q4-3.5 8 0" stroke="#16122B" strokeWidth="2.1" fill="none" strokeLinecap="round" />;
    }
    if (mood === "happy" || mood === "hype") {
      return <path d="M26 44.5q6 6.5 12 0z" stroke="#16122B" strokeWidth="2" fill="#FF7A7A" strokeLinejoin="round" />;
    }
    if (mood === "rich") {
      return <path d="M27.5 45.5q5 4 9.5 -0.5" stroke="#16122B" strokeWidth="2.1" fill="none" strokeLinecap="round" />;
    }
    return <path d="M28 46q4 3 8 0" stroke="#16122B" strokeWidth="2.1" fill="none" strokeLinecap="round" />;
  };

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* Ears */}
      <circle cx="15" cy="16" r="10" fill="#B9824F" stroke="#16122B" strokeWidth="2.2" />
      <circle cx="49" cy="16" r="10" fill="#B9824F" stroke="#16122B" strokeWidth="2.2" />
      <circle cx="15" cy="16" r="5" fill="#F3C9A0" />
      <circle cx="49" cy="16" r="5" fill="#F3C9A0" />

      {/* Head */}
      <circle cx="32" cy="35" r="24" fill="#C98F5A" stroke="#16122B" strokeWidth="2.2" />

      {/* Snout */}
      <ellipse cx="32" cy="44" rx="12.5" ry="9" fill="#F6D8B8" />

      {/* Eyes */}
      {renderEyes()}

      {/* Nose */}
      <ellipse cx="32" cy="40" rx="4.1" ry="3" fill="#16122B" />

      {/* Mouth */}
      {renderMouth()}

      {/* Rosy cheeks */}
      <circle cx="17.5" cy="40" r="3.6" fill="#F2A7A0" opacity=".88" />
      <circle cx="46.5" cy="40" r="3.6" fill="#F2A7A0" opacity=".88" />

      {/* Guard shield badge */}
      {mood === "guard" && (
        <g>
          <rect x="19" y="54.5" width="26" height="8" rx="4" fill="#3DDC97" stroke="#16122B" strokeWidth="1.8" />
          <path d="M28.5 58.5l2.2 2 4.8-4" stroke="#16122B" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {/* Sparkle for hype/happy */}
      {(mood === "hype" || mood === "happy") && (
        <path
          d="M55 7l1.2 3.2L59.5 11.5l-3.3 1.2L55 16l-1.2-3.3-3.3-1.2 3.3-1.3z"
          fill="#FFE45C"
          stroke="#16122B"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
