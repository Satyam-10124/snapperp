// Hoodie Ted: chibi Ted in his teal hoodie (about 1.6 heads tall, cel-shaded, rim light).
// Poses map to app moments: sit (idle), phone (snapping), detect (wall hunting), zen (breather), win (target hit).
import type { CSSProperties } from "react";
import type { TeddyOutfit } from "./Teddy";

export type TedPose = "sit" | "phone" | "detect" | "zen" | "win" | "sad";

const INK = "#16122B";
const HOOD = "#0F3D36";
const HOOD_S = "#0A2B26";
const PAW = "#F6D8B8";

function Arms({ pose }: { pose: TedPose }) {
  const paw = (cx: number, cy: number) => <circle cx={cx} cy={cy} r="6.5" fill={PAW} stroke={INK} strokeWidth="2" />;
  const sleeve = (cx: number, cy: number, rot: number, ry = 13) => (
    <ellipse cx={cx} cy={cy} rx="9" ry={ry} fill={HOOD} stroke={INK} strokeWidth="2.4" transform={`rotate(${rot} ${cx} ${cy})`} />
  );
  switch (pose) {
    case "phone":
      return (
        <g>
          <rect x="44" y="94" width="32" height="24" rx="5" fill={INK} />
          <rect x="47" y="97" width="26" height="18" rx="3" fill="#C3F8E2" />
          <path d="M49 112l6-5 5 3 6-7 5 3" stroke="#146B4C" strokeWidth="2" fill="none" strokeLinecap="round" />
          {paw(44, 110)}
          {paw(76, 110)}
        </g>
      );
    case "detect":
      return (
        <g>
          {sleeve(34, 104, 20)}
          {paw(38, 116)}
          <path d="M84 104l12-14" stroke="#C98F5A" strokeWidth="5" strokeLinecap="round" />
          <circle cx="102" cy="80" r="13" fill="rgba(210,244,255,0.6)" stroke={INK} strokeWidth="3" />
          <path d="M96 74a7 7 0 0 1 8-3" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          {paw(84, 106)}
        </g>
      );
    case "zen":
      return (
        <g>
          <ellipse cx="60" cy="134" rx="44" ry="8" fill="#97FCE4" stroke={INK} strokeWidth="2.2" />
          {paw(46, 114)}
          {paw(74, 114)}
        </g>
      );
    case "win":
      return (
        <g>
          {sleeve(30, 86, -30, 14)}
          {sleeve(90, 86, 30, 14)}
          {paw(24, 74)}
          {paw(96, 74)}
        </g>
      );
    default:
      return (
        <g>
          {sleeve(34, 104, 20)}
          {sleeve(86, 104, -20)}
          {paw(38, 116)}
          {paw(82, 116)}
        </g>
      );
  }
}

function Eyes({ pose }: { pose: TedPose }) {
  if (pose === "sad")
    return (
      <g>
        <path d="M35 44q6-1 12-6M73 38q6 5 12 6" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <ellipse cx="43" cy="55" rx="6.5" ry="8" fill={INK} />
        <ellipse cx="77" cy="55" rx="6.5" ry="8" fill={INK} />
        <circle cx="45.5" cy="51.5" r="2.8" fill="#fff" />
        <circle cx="79.5" cy="51.5" r="2.8" fill="#fff" />
        <circle cx="41.5" cy="58.5" r="1.3" fill="#fff" />
        <circle cx="75.5" cy="58.5" r="1.3" fill="#fff" />
        <path d="M37 62q-3 6 0 10q3-4 0-10z" fill="#8FD3FF" stroke={INK} strokeWidth="1.4" />
      </g>
    );
  if (pose === "zen")
    return <path d="M36 56q6 5 12 0M72 56q6 5 12 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />;
  if (pose === "win")
    return <path d="M36 55q6-7 12 0M72 55q6-7 12 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />;
  if (pose === "detect")
    return (
      <g>
        <ellipse cx="44" cy="54" rx="6" ry="7.5" fill={INK} />
        <circle cx="46.5" cy="51" r="2.4" fill="#fff" />
        <path d="M70 55q7-4 14 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    );
  return (
    <g className="ted-blink">
      <ellipse cx="44" cy="54" rx="6" ry="7.5" fill={INK} />
      <ellipse cx="76" cy="54" rx="6" ry="7.5" fill={INK} />
      <circle cx="46.5" cy="51" r="2.4" fill="#fff" />
      <circle cx="78.5" cy="51" r="2.4" fill="#fff" />
      <circle cx="42.5" cy="57.5" r="1.1" fill="#fff" />
      <circle cx="74.5" cy="57.5" r="1.1" fill="#fff" />
    </g>
  );
}

function Outfit({ outfit }: { outfit: TeddyOutfit }) {
  if (outfit === "crown")
    return (
      <g>
        <path d="M42 18L45 2 53 11 60 -2 67 11 75 2 78 18Z" fill="#FFE45C" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="60" cy="12" r="2.5" fill="#FF7A7A" />
      </g>
    );
  if (outfit === "beanie")
    return (
      <g>
        <path d="M24 34Q26 8 60 8T96 34Z" fill="#97FCE4" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="22" y="28" width="76" height="9" rx="4.5" fill="#FFE45C" stroke={INK} strokeWidth="2" />
        <circle cx="60" cy="6" r="6" fill="#FF7A7A" stroke={INK} strokeWidth="2" />
      </g>
    );
  if (outfit === "headset")
    return (
      <g>
        <path d="M20 54Q20 12 60 12T100 54" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <rect x="12" y="46" width="13" height="20" rx="6" fill="#FF7A7A" stroke={INK} strokeWidth="2.2" />
        <rect x="95" y="46" width="13" height="20" rx="6" fill="#FF7A7A" stroke={INK} strokeWidth="2.2" />
      </g>
    );
  if (outfit === "shades")
    return (
      <g>
        <rect x="34" y="24" width="20" height="10" rx="5" fill={INK} />
        <rect x="66" y="24" width="20" height="10" rx="5" fill={INK} />
        <path d="M54 28h12" stroke={INK} strokeWidth="2.4" />
        <path d="M38 26l4 4M70 26l4 4" stroke="#97FCE4" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    );
  return null;
}

export default function HoodieTed({
  pose = "sit",
  size = 150,
  outfit = "none",
  label,
  className = "",
  style,
}: {
  pose?: TedPose;
  size?: number;
  outfit?: TeddyOutfit;
  label?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const h = Math.round((size * 146) / 120);
  const mouth =
    pose === "sad" ? (
      <path d="M53 75q7-6 14 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    ) : pose === "win" ? (
      <path d="M52 71q8 9 16 0z" fill="#FF7A7A" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
    ) : pose === "zen" ? (
      <path d="M55 72q5 3 10 0" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    ) : (
      <path d="M53 71q3.5 3 7 0q3.5 3 7 0" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    );
  return (
    <svg
      width={size}
      height={h}
      viewBox="0 -6 120 146"
      role="img"
      aria-label={label ?? `Ted, ${pose}`}
      className={`ted ${className}`}
      style={style}
      overflow="visible"
    >
      {pose !== "zen" && (
        <g>
          <ellipse cx="47" cy="128" rx="10" ry="7" fill="#C98F5A" stroke={INK} strokeWidth="2.4" />
          <ellipse cx="73" cy="128" rx="10" ry="7" fill="#C98F5A" stroke={INK} strokeWidth="2.4" />
          <ellipse cx="47" cy="129" rx="4.5" ry="3" fill="#F2A7A0" />
          <ellipse cx="73" cy="129" rx="4.5" ry="3" fill="#F2A7A0" />
        </g>
      )}
      <path d="M30 92q0-12 14-14h32q14 2 14 14v22q0 14-14 14H44q-14 0-14-14z" fill={HOOD} stroke={INK} strokeWidth="2.6" />
      <path d="M78 80q12 4 12 14v20q0 12-12 13z" fill={HOOD_S} opacity=".55" />
      <path d="M44 112h32q-2 10-16 10t-16-10z" fill={HOOD_S} stroke={INK} strokeWidth="1.8" />
      <path d="M52 82v12M68 82v12" stroke="#97FCE4" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="52" cy="95" r="2" fill="#97FCE4" />
      <circle cx="68" cy="95" r="2" fill="#97FCE4" />
      <path d="M60 98q5 6 0 10q-5-4 0-10z" fill="#FFE45C" stroke={INK} strokeWidth="1.4" />
      <Arms pose={pose} />
      <circle cx="28" cy="26" r="13" fill="#C98F5A" stroke={INK} strokeWidth="2.6" />
      <circle cx="92" cy="26" r="13" fill="#C98F5A" stroke={INK} strokeWidth="2.6" />
      <circle cx="28" cy="26" r="6.5" fill="#F3C9A0" />
      <circle cx="92" cy="26" r="6.5" fill="#F3C9A0" />
      <ellipse cx="60" cy="56" rx="42" ry="37" fill="#C98F5A" stroke={INK} strokeWidth="2.8" />
      <path d="M88 30q14 14 10 34q-4 18-22 26q16-14 16-32q0-16-4-28z" fill="#B07A48" opacity=".75" />
      <path d="M28 40q6-14 22-20" stroke="#fff" strokeWidth="3.2" fill="none" strokeLinecap="round" opacity=".8" />
      <ellipse cx="60" cy="70" rx="18" ry="12.5" fill={PAW} />
      <Eyes pose={pose} />
      <ellipse cx="60" cy="64" rx="5" ry="3.6" fill={INK} />
      <circle cx="58.5" cy="63" r="1.2" fill="#fff" />
      {mouth}
      <ellipse cx="31" cy="66" rx="6" ry="4" fill="#F2A7A0" opacity=".9" />
      <ellipse cx="89" cy="66" rx="6" ry="4" fill="#F2A7A0" opacity=".9" />
      <Outfit outfit={outfit} />
    </svg>
  );
}

/** Pip, the honey bee: reward sidekick (jar, freeze, stickers). */
export function Pip({ size = 44, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={Math.round(size * 0.92)} viewBox="0 0 120 110" role="img" aria-label="Pip the bee" className={className}>
      <ellipse cx="44" cy="30" rx="22" ry="16" fill="#E9FAFF" stroke={INK} strokeWidth="3" transform="rotate(-20 44 30)" className="pip-wing" />
      <ellipse cx="78" cy="28" rx="22" ry="16" fill="#E9FAFF" stroke={INK} strokeWidth="3" transform="rotate(20 78 28)" className="pip-wing" />
      <ellipse cx="60" cy="66" rx="40" ry="32" fill="#FFE45C" stroke={INK} strokeWidth="3.2" />
      <path d="M40 40q-4 26 0 52M60 34v64M80 40q4 26 0 52" stroke={INK} strokeWidth="7" fill="none" opacity=".9" />
      <circle cx="47" cy="62" r="4.5" fill={INK} />
      <circle cx="73" cy="62" r="4.5" fill={INK} />
      <circle cx="48.5" cy="60.5" r="1.6" fill="#fff" />
      <circle cx="74.5" cy="60.5" r="1.6" fill="#fff" />
      <path d="M54 72q6 6 12 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="38" cy="70" r="4.5" fill="#F2A7A0" />
      <circle cx="82" cy="70" r="4.5" fill="#F2A7A0" />
    </svg>
  );
}

/** Deep-teal scene background with mint topographic rings and sparkles. Fills its positioned parent. */
export function TealScene({ cx = 0.6, cy = 0.4, rot = 12, rings = 8 }: { cx?: number; cy?: number; rot?: number; rings?: number }) {
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="400" fill="#0B2F2A" />
      {Array.from({ length: rings }).map((_, i) => (
        <ellipse
          key={i}
          cx={400 * cx}
          cy={400 * cy}
          rx={(28 + i * 30) * 1.3}
          ry={28 + i * 30}
          fill="none"
          stroke="rgba(151,252,228,0.13)"
          strokeWidth="1.5"
          transform={`rotate(${rot} ${400 * cx} ${400 * cy})`}
        />
      ))}
      <path
        d="M48 80l2 5 5 2-5 2-2 5-2-5-5-2 5-2z M344 220l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z M120 312l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z"
        fill="#97FCE4"
        opacity=".85"
        className="twinkle"
      />
    </svg>
  );
}
