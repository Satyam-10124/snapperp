// Market buddies: Ted's friends who star on receipt cards, drawn in Ted's exact style
// (chibi, about 1.6 heads tall, cel shade on the right, white rim light, hoodie body).
//   Brio   — caramel bull in a mint hoodie: winning trades
//   Drizzle — storm-grey bear in a coral raincoat with a mint umbrella: stopped-out trades
//   Mochi  — cream calico cat in a sky hoodie, hugging a honey pot: breakeven / scratch trades
import type { CSSProperties, ReactNode } from "react";

const INK = "#16122B";

type Outfit = { hood: string; hoodS: string; string: string; feet: string; sole: string; badge: ReactNode };

function Body({ o }: { o: Outfit }) {
  return (
    <g>
      <ellipse cx="47" cy="128" rx="10" ry="7" fill={o.feet} stroke={INK} strokeWidth="2.4" />
      <ellipse cx="73" cy="128" rx="10" ry="7" fill={o.feet} stroke={INK} strokeWidth="2.4" />
      <ellipse cx="47" cy="129" rx="4.5" ry="3" fill={o.sole} />
      <ellipse cx="73" cy="129" rx="4.5" ry="3" fill={o.sole} />
      <path d="M30 92q0-12 14-14h32q14 2 14 14v22q0 14-14 14H44q-14 0-14-14z" fill={o.hood} stroke={INK} strokeWidth="2.6" />
      <path d="M78 80q12 4 12 14v20q0 12-12 13z" fill={o.hoodS} opacity=".55" />
      <path d="M44 112h32q-2 10-16 10t-16-10z" fill={o.hoodS} stroke={INK} strokeWidth="1.8" />
      <path d="M52 82v12M68 82v12" stroke={o.string} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="52" cy="95" r="2" fill={o.string} />
      <circle cx="68" cy="95" r="2" fill={o.string} />
      {o.badge}
    </g>
  );
}

const paw = (cx: number, cy: number, fill: string, r = 6.5) => <circle cx={cx} cy={cy} r={r} fill={fill} stroke={INK} strokeWidth="2" />;
const sleeve = (cx: number, cy: number, rot: number, fill: string, ry = 13) => (
  <ellipse cx={cx} cy={cy} rx="9" ry={ry} fill={fill} stroke={INK} strokeWidth="2.4" transform={`rotate(${rot} ${cx} ${cy})`} />
);
const blush = (c = "#F2A7A0") => (
  <g>
    <ellipse cx="31" cy="66" rx="6" ry="4" fill={c} opacity=".9" />
    <ellipse cx="89" cy="66" rx="6" ry="4" fill={c} opacity=".9" />
  </g>
);
const rim = <path d="M28 40q6-14 22-20" stroke="#fff" strokeWidth="3.2" fill="none" strokeLinecap="round" opacity=".8" />;

type Props = { size?: number; className?: string; style?: CSSProperties; label?: string };
function Frame({ size = 150, className = "", style, label, children }: Props & { children: ReactNode }) {
  return (
    <svg width={size} height={Math.round((size * 166) / 120)} viewBox="0 -26 120 166" role="img" aria-label={label} className={className} style={style} overflow="visible">
      {children}
    </svg>
  );
}

/** Brio the bull — wins. The crypto-boom bull, drawn as Ted's cute buddy: chestnut fur, gold horns, gold nose ring, green candles. */
export function Brio(p: Props) {
  const FUR = "#B0683A", SHADE = "#8C4E28", MUZ = "#F7D6B8", GOLD = "#FFD23F", HOOF = "#4A2A1A";
  return (
    <Frame {...p} label={p.label ?? "Brio the bull, celebrating a win"}>
      {/* rising green candles behind */}
      <g stroke={INK} strokeWidth="1.8">
        <path d="M-2 122v-16M8 108v-20" />
        <rect x="-6" y="108" width="8" height="12" rx="1.5" fill="#3DDC97" />
        <rect x="4" y="90" width="8" height="16" rx="1.5" fill="#3DDC97" />
        <path d="M104 120v-18M113 104v-24M122 86v-30" />
        <rect x="100" y="104" width="8" height="13" rx="1.5" fill="#3DDC97" />
        <rect x="109" y="84" width="8" height="18" rx="1.5" fill="#3DDC97" />
        <rect x="118" y="60" width="8" height="24" rx="1.5" fill="#3DDC97" />
      </g>
      <path d="M6 -6l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill={GOLD} stroke={INK} strokeWidth="1.4" />
      <path d="M116 -14l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" fill="#97FCE4" stroke={INK} strokeWidth="1.4" />
      <Body o={{ hood: "#3DDC97", hoodS: "#1F9E6A", string: GOLD, feet: HOOF, sole: "#8C4E28",
        badge: <path d="M60 96l7 8h-4v7h-6v-7h-4z" fill={GOLD} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" /> }} />
      {/* both arms up, like Ted's win */}
      {sleeve(30, 86, -30, "#3DDC97", 14)}
      {sleeve(90, 86, 30, "#3DDC97", 14)}
      {paw(24, 74, HOOF)}
      {paw(96, 74, HOOF)}
      {/* curvy gold horns */}
      <path d="M36 26Q22 24 18 8Q16 -2 22 -6Q24 8 40 16z" fill={GOLD} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M84 26Q98 24 102 8Q104 -2 98 -6Q96 8 80 16z" fill={GOLD} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M22 4q2 8 10 12M98 4q-2 8-10 12" stroke="#FFF3B0" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* floppy ears */}
      <ellipse cx="17" cy="44" rx="12" ry="7" fill={FUR} stroke={INK} strokeWidth="2.4" transform="rotate(-20 17 44)" />
      <ellipse cx="103" cy="44" rx="12" ry="7" fill={FUR} stroke={INK} strokeWidth="2.4" transform="rotate(20 103 44)" />
      <ellipse cx="18" cy="44" rx="6.5" ry="3" fill="#F2A7A0" transform="rotate(-20 18 44)" />
      <ellipse cx="102" cy="44" rx="6.5" ry="3" fill="#F2A7A0" transform="rotate(20 102 44)" />
      {/* head */}
      <ellipse cx="60" cy="56" rx="42" ry="37" fill={FUR} stroke={INK} strokeWidth="2.8" />
      <path d="M88 30q14 14 10 34q-4 18-22 26q16-14 16-32q0-16-4-28z" fill={SHADE} opacity=".7" />
      {rim}
      {/* fluffy forelock */}
      <path d="M44 24q2-12 10-8q4-10 12-2q8-6 10 6q2 6-4 6q-6-6-14-2q-8-4-14 0z" fill="#7A4022" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      {/* big glossy eyes + small confident brows */}
      <path d="M36 40l10 3M84 40l-10 3" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="44" cy="53" rx="6.5" ry="7.5" fill={INK} />
      <ellipse cx="76" cy="53" rx="6.5" ry="7.5" fill={INK} />
      <circle cx="46.5" cy="50" r="2.6" fill="#fff" />
      <circle cx="78.5" cy="50" r="2.6" fill="#fff" />
      <circle cx="42.5" cy="56.5" r="1.2" fill="#fff" />
      <circle cx="74.5" cy="56.5" r="1.2" fill="#fff" />
      {/* soft muzzle, nostrils, little gold ring, open grin */}
      <ellipse cx="60" cy="73" rx="21" ry="13" fill={MUZ} stroke={INK} strokeWidth="2.2" />
      <ellipse cx="52.5" cy="69" rx="2.6" ry="3.4" fill={INK} />
      <ellipse cx="67.5" cy="69" rx="2.6" ry="3.4" fill={INK} />
      <path d="M55.5 72.5a4.5 4.5 0 0 0 9 0" fill="none" stroke={GOLD} strokeWidth="2.6" />
      <path d="M52 78q8 8 16 0z" fill="#FF7A7A" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M56 81q4 3 8 0" fill="#FFB3BE" />
      <ellipse cx="31" cy="66" rx="6" ry="4" fill="#F2A7A0" opacity=".9" />
      <ellipse cx="89" cy="66" rx="6" ry="4" fill="#F2A7A0" opacity=".9" />
    </Frame>
  );
}

/** Drizzle the storm bear — losses. Calm, umbrella up, "risk kept". Clearly not Ted: grey-blue fur, coral raincoat. */
export function Drizzle(p: Props) {
  const FUR = "#8A97B0", SHADE = "#6F7C96", MUZ = "#E3E8F2";
  return (
    <Frame {...p} label={p.label ?? "Drizzle the storm bear, calm under an umbrella"}>
      {/* rain */}
      <g stroke="#6B85C9" strokeWidth="2.2" strokeLinecap="round">
        <path d="M6 40l-3 7M14 64l-3 7M108 62l-3 7M116 86l-3 7M4 96l-3 7" />
      </g>
      <Body o={{ hood: "#FF8FA3", hoodS: "#E0607E", string: "#FFE45C", feet: "#5D6880", sole: "#B9C3D6",
        badge: <path d="M60 97q5 6 4 9a4 4 0 0 1-8 0q-1-3 4-9z" fill="#97FCE4" stroke={INK} strokeWidth="1.4" /> }} />
      {/* umbrella */}
      <path d="M82 -2L90 104q1 7 6 6q4-1 3-6" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <g transform="rotate(-6 82 0)">
        <path d="M40 6Q82 -42 124 6q-10.5-6-21 0q-10.5-6-21 0q-10.5-6-21 0q-10.5-6-21 0z" fill="#97FCE4" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M82 -24V2" stroke={INK} strokeWidth="1.6" opacity=".5" />
        <path d="M56 -6q12-14 26-16" stroke="#fff" strokeWidth="2.8" fill="none" strokeLinecap="round" opacity=".9" />
        <circle cx="82" cy="-25" r="2.6" fill="#FFE45C" stroke={INK} strokeWidth="1.6" />
      </g>
      {sleeve(34, 104, 20, "#FF8FA3")}
      {paw(38, 116, FUR)}
      {sleeve(84, 100, -35, "#FF8FA3")}
      {paw(88, 106, FUR)}
      {/* ears */}
      <circle cx="28" cy="26" r="13" fill={FUR} stroke={INK} strokeWidth="2.6" />
      <circle cx="92" cy="26" r="13" fill={FUR} stroke={INK} strokeWidth="2.6" />
      <circle cx="28" cy="26" r="6.5" fill="#C9D2E3" />
      <circle cx="92" cy="26" r="6.5" fill="#C9D2E3" />
      {/* head */}
      <ellipse cx="60" cy="56" rx="42" ry="37" fill={FUR} stroke={INK} strokeWidth="2.8" />
      <path d="M88 30q14 14 10 34q-4 18-22 26q16-14 16-32q0-16-4-28z" fill={SHADE} opacity=".75" />
      {rim}
      <ellipse cx="60" cy="70" rx="18" ry="12.5" fill={MUZ} />
      {/* calm, relieved eyes: "risk kept" */}
      <path d="M36 55q6 5 12 0M72 55q6 5 12 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M34 47q6-3 12-1M74 46q6-2 12 1" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7" />
      <ellipse cx="60" cy="64" rx="5" ry="3.6" fill={INK} />
      <circle cx="58.5" cy="63" r="1.2" fill="#fff" />
      <path d="M54 72q6 4 12 0" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {blush("#E9A8B8")}
    </Frame>
  );
}

/** Mochi the calico cat — breakeven and scratch trades. Dozing, hugging a honey pot. */
export function Mochi(p: Props) {
  const FUR = "#F4E2C4", SHADE = "#DCC39A", PATCH = "#E8A25C";
  return (
    <Frame {...p} label={p.label ?? "Mochi the cat, dozing on a honey pot"}>
      <text x="96" y="8" fontSize="14" fontWeight="900" fill="#0F8F77" fontFamily="Nunito, system-ui">z</text>
      <text x="106" y="-4" fontSize="10" fontWeight="900" fill="#0F8F77" fontFamily="Nunito, system-ui">z</text>
      {/* tail */}
      <path d="M86 122q30 2 24-26q-3-12 6-16" stroke={INK} strokeWidth="11" fill="none" strokeLinecap="round" />
      <path d="M86 122q30 2 24-26q-3-12 6-16" stroke={FUR} strokeWidth="6.5" fill="none" strokeLinecap="round" />
      <path d="M113 86q-1-5 3-6" stroke={PATCH} strokeWidth="6.5" fill="none" strokeLinecap="round" />
      <Body o={{ hood: "#7FB8E0", hoodS: "#5A95C2", string: "#FFE45C", feet: FUR, sole: "#F2A7A0",
        badge: null }} />
      {/* honey pot hug */}
      <path d="M44 100h32l-3 20H47z" fill="#FFE45C" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <rect x="41" y="95" width="38" height="7" rx="3.5" fill="#E8B92E" stroke={INK} strokeWidth="2" />
      <path d="M52 102q0 6 3 6q3 0 3-6" fill="#F5A623" stroke={INK} strokeWidth="1.4" />
      <path d="M50 108q2 3 5 2" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity=".8" />
      {paw(42, 106, FUR)}
      {paw(78, 106, FUR)}
      {/* ears */}
      <path d="M22 36L24 4 48 22z" fill={PATCH} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M98 36L96 4 72 22z" fill={FUR} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M27 28L28 13 39 22z" fill="#F2A7A0" />
      <path d="M93 28L92 13 81 22z" fill="#F2A7A0" />
      {/* head */}
      <ellipse cx="60" cy="56" rx="42" ry="35" fill={FUR} stroke={INK} strokeWidth="2.8" />
      <path d="M26 40q4-18 24-22q-10 10-8 22q-8-4-16 0z" fill={PATCH} />
      <path d="M88 30q14 14 10 34q-4 18-22 26q16-14 16-32q0-16-4-28z" fill={SHADE} opacity=".75" />
      {rim}
      {/* dozing eyes */}
      <path d="M36 56q6 5 12 0M72 56q6 5 12 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M58 64h4l-2 3z" fill="#F07C8C" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M53 70q3.5 3 7 0q3.5 3 7 0" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M20 62l14 2M20 70l14-1M100 62l-14 2M100 70l-14-1" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {blush()}
    </Frame>
  );
}

export type TradeOutcome = "win" | "loss" | "scratch";

/** Classify a closed trade for the receipt art. Near-zero results (under 0.1R or a cent) count as a scratch. */
export function tradeOutcome(pnlUsd: number, rMultiple: number): TradeOutcome {
  if (Math.abs(pnlUsd) < 0.01 || Math.abs(rMultiple) < 0.1) return "scratch";
  return pnlUsd > 0 ? "win" : "loss";
}

const SCENES: Record<TradeOutcome, { bg: string; ring: string }> = {
  win: { bg: "#FFF3C4", ring: "#E9C860" },
  loss: { bg: "#DDE6F7", ring: "#8FA6D8" },
  scratch: { bg: "#E8F7F2", ring: "#7DD9C0" },
};

/** Receipt backdrop per outcome: sunrise for wins, rain for losses, mint mist for scratches; mint-style rings throughout. */
export function OutcomeScene({ outcome }: { outcome: TradeOutcome }) {
  const s = SCENES[outcome];
  return (
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 320 156" preserveAspectRatio="none" aria-hidden="true">
      <rect width="320" height="156" fill={s.bg} />
      {[1, 2, 3, 4, 5, 6, 7].map((i) => (
        <ellipse key={i} cx="160" cy="92" rx={34 * i} ry={24 * i} fill="none" stroke={s.ring} strokeWidth="1.3" opacity={0.55 - i * 0.06} />
      ))}
      {outcome === "loss" && (
        <g>
          <path d="M38 44q-14 0-13-10q1-9 13-8q3-12 17-10q10 1 13 9q5-6 14-4q12 4 9 14q10 0 10 9z" fill="#F4F6FB" stroke="#16122B" strokeWidth="2" strokeLinejoin="round" />
          <path d="M48 50l-3 7M66 52l-3 7M84 50l-3 7M260 70l-3 7M60 100l-3 7M282 104l-3 7" stroke="#6B85C9" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {outcome === "win" && (
        <g fill="#FFE45C" stroke="#16122B" strokeWidth="1.2">
          <path d="M40 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
          <path d="M282 50l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
        </g>
      )}
    </svg>
  );
}

/** The character for a closed trade: Brio on wins, sad Ted on stop-outs, Mochi on scratches. */
export const OUTCOME_LINE: Record<TradeOutcome, string> = {
  win: "Clean read. Bull run, baby!",
  loss: "Ouch. But my stop held, exactly as planned.",
  scratch: "Scratch trade. Capital safe.",
};
