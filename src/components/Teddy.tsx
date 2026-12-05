// Ted, the original SnapPerp neo-cute mascot bear.
// mood: "idle" | "happy" | "guard" | "hype" | "sad" | "rich"

export type TeddyMood = "idle" | "happy" | "guard" | "hype" | "sad" | "rich";
/** Cosmetic only. Unlocked by level: 2 beanie, 3 headset, 4 shades, 5 crown. */
export type TeddyOutfit = "none" | "beanie" | "headset" | "shades" | "crown";
export const OUTFITS: { level: number; outfit: TeddyOutfit; name: string }[] = [
  { level: 1, outfit: "none", name: "Fresh cub" },
  { level: 2, outfit: "beanie", name: "Wall-watch beanie" },
  { level: 3, outfit: "headset", name: "Scalper headset" },
  { level: 4, outfit: "shades", name: "Ratchet shades" },
  { level: 5, outfit: "crown", name: "HyperWhale crown" },
];
export const outfitForLevel = (level: number): TeddyOutfit =>
  [...OUTFITS].reverse().find((o) => level >= o.level)?.outfit ?? "none";

function Outfit({ outfit }: { outfit: TeddyOutfit }) {
  const ink = "#16122B";
  if (outfit === "beanie")
    return (
      <g>
        <path d="M10.5 25Q11 6.5 32 6.5T53.5 25Z" fill="#97FCE4" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="9" y="20.5" width="46" height="7" rx="3.5" fill="#FFE45C" stroke={ink} strokeWidth="2" />
        <circle cx="32" cy="5.5" r="4.2" fill="#FF7A7A" stroke={ink} strokeWidth="1.8" />
      </g>
    );
  if (outfit === "headset")
    return (
      <g>
        <path d="M10 30Q10 7 32 7T54 30" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" />
        <rect x="4.5" y="25" width="9" height="13" rx="4" fill="#FF7A7A" stroke={ink} strokeWidth="2" />
        <rect x="50.5" y="25" width="9" height="13" rx="4" fill="#FF7A7A" stroke={ink} strokeWidth="2" />
        <path d="M9 38Q10 50 22 50.5" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
        <circle cx="23" cy="50.5" r="2.4" fill={ink} />
      </g>
    );
  if (outfit === "shades")
    return (
      <g>
        <rect x="16" y="11.5" width="13" height="7.5" rx="3.5" fill={ink} />
        <rect x="35" y="11.5" width="13" height="7.5" rx="3.5" fill={ink} />
        <path d="M29 14.5h6" stroke={ink} strokeWidth="2.2" />
        <path d="M18.5 13.5l3 3M37.5 13.5l3 3" stroke="#97FCE4" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    );
  if (outfit === "crown")
    return (
      <g>
        <path d="M20 14L21.5 2.5 27 9 32 0.8 37 9 42.5 2.5 44 14Z" fill="#FFE45C" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="32" cy="10" r="1.8" fill="#FF7A7A" />
        <circle cx="25" cy="11.2" r="1.3" fill="#97FCE4" />
        <circle cx="39" cy="11.2" r="1.3" fill="#97FCE4" />
      </g>
    );
  return null;
}

export default function Teddy({
  size = 44,
  mood = "idle",
  outfit = "none",
  className = "",
}: {
  size?: number;
  mood?: TeddyMood;
  outfit?: TeddyOutfit;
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
    <svg width={size} height={size} viewBox="0 0 64 64" className={`ted ${className}`} aria-hidden="true" overflow="visible">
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

      <Outfit outfit={outfit} />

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
