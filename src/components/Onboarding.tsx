import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import HoodieTed, { Pip, TealScene, type TedPose } from "./HoodieTed";

const KEY = "snapperp_onboarded_v1";

export function needsOnboarding(): boolean {
  try {
    return !localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

const STEPS: Array<{ pose: TedPose; kicker: string; title: string; body: string; art: "walls" | "risk" | "swipe" }> = [
  {
    pose: "detect",
    kicker: "Meet Ted.",
    title: "He reads the walls.",
    body: "Big buyers and sellers leave walls in the order book. Ted checks five exchanges and turns the cleanest one into a single card.",
    art: "walls",
  },
  {
    pose: "phone",
    kicker: "Pick your risk.",
    title: "Ted sets the stop.",
    body: "Choose $1, $2, $5 or $10. Ted sets the stop so that's the most a snap can lose, and sets a target about 2× bigger.",
    art: "risk",
  },
  {
    pose: "win",
    kicker: "Swipe right to snap.",
    title: "Collect the honey.",
    body: "Right snaps, left skips. Start with $1,000 of play money; 3 practice wins unlock real USDC. Pip fills your honey jar as you go.",
    art: "swipe",
  },
];

function Art({ kind }: { kind: "walls" | "risk" | "swipe" }) {
  if (kind === "walls") {
    return (
      <div className="w-full flex items-end gap-1 h-16 px-6" aria-hidden="true">
        {[30, 44, 90, 38, 26, 20, 34, 50, 22].map((h, i) => (
          <div key={i} className={`flex-1 rounded-t-md border-2 border-ink ${i < 5 ? "bg-long" : "bg-short"}`} style={{ height: `${h}%` }} />
        ))}
      </div>
    );
  }
  if (kind === "risk") {
    return (
      <div className="w-full grid grid-cols-2 gap-2 px-4" aria-hidden="true">
        <div className="rounded-2xl border-2 border-ink bg-short-tint p-3 text-center">
          <div className="text-[11px] font-extrabold text-short-ink">If wrong</div>
          <div className="font-display font-bold text-2xl">-$2</div>
        </div>
        <div className="rounded-2xl border-2 border-ink bg-long-tint p-3 text-center">
          <div className="text-[11px] font-extrabold text-long-ink">If right</div>
          <div className="font-display font-bold text-2xl">+$4</div>
        </div>
      </div>
    );
  }
  return (
    <div className="w-full flex items-center justify-center gap-3" aria-hidden="true">
      <span className="chip bg-card text-[#16122B]">← skip</span>
      <motion.div
        className="w-24 h-28 rounded-[18px] bg-card sticker"
        animate={{ x: [0, 26, 0], rotate: [0, 6, 0] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      />
      <span className="chip bg-long">snap →</span>
    </div>
  );
}

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const finish = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    onDone();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden" role="dialog" aria-modal="true" aria-label="Welcome to SnapPerp">
      <TealScene cx={0.5} cy={0.3} rings={9} />
      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -40, opacity: 0 }}
          transition={{ type: "spring", stiffness: 340, damping: 30 }}
          className="relative w-full max-w-[400px] h-full max-h-[860px] px-6 pt-5 pb-8 flex flex-col gap-4 text-[#F2FFFB]"
        >
          <div className="flex items-center justify-between">
            <div className="flex gap-1.5" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
              {STEPS.map((_, k) => (
                <span key={k} className={`h-2 rounded-full ${k === i ? "w-7 bg-[#FFE45C]" : "w-2 bg-[#97FCE4]/40"}`} />
              ))}
            </div>
            <button onClick={finish} className="text-[#97FCE4] text-[13px] font-black px-2 py-1">
              Skip
            </button>
          </div>
          <div className="relative flex-1 min-h-[220px] flex items-end justify-center">
            {i === 2 && (
              <div className="absolute right-6 top-4 bob">
                <Pip size={54} />
              </div>
            )}
            <HoodieTed pose={step.pose} size={210} />
          </div>
          <div>
            <h2 className="m-0 font-display font-bold text-[32px] leading-[1.05]">
              {step.kicker}
              <br />
              <span className="text-[#FFE45C]">{step.title}</span>
            </h2>
            <p className="mt-3 mb-0 text-[15px] font-bold text-[#BFEFE3] leading-relaxed">{step.body}</p>
          </div>
          <div className="rounded-[20px] bg-[#0F3D36] border-2 border-[#97FCE4]/60 py-3">
            <Art kind={step.art} />
          </div>
          <button
            onClick={() => (last ? finish() : setI(i + 1))}
            className="h-14 rounded-[20px] bg-[#FFE45C] text-[#16122B] border-[2.5px] border-[#16122B] shadow-[4px_4px_0_#97FCE4] press font-display font-bold text-[18px]"
          >
            {last ? "Start with $1,000 play money" : "Next"}
          </button>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
