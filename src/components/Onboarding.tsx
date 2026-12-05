import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import Teddy, { type TeddyMood } from "./Teddy";

const KEY = "snapperp_onboarded_v1";

export function needsOnboarding(): boolean {
  try {
    return !localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

const STEPS: Array<{ mood: TeddyMood; title: string; body: string; art: "walls" | "risk" | "swipe" }> = [
  {
    mood: "idle",
    title: "Ted reads the order book",
    body: "Big buyers and sellers leave walls of orders. Ted finds the cleanest one across 3 exchanges and turns it into a card.",
    art: "walls",
  },
  {
    mood: "guard",
    title: "You only risk what you pick",
    body: "Choose $1, $2, $5 or $10. Ted sets the stop so that's the most a snap can lose, and sets a target about 2× bigger.",
    art: "risk",
  },
  {
    mood: "hype",
    title: "Swipe right to snap",
    body: "Right = snap the trade. Left = skip. Start with $1,000 of play money; win 3 practice snaps to unlock real USDC.",
    art: "swipe",
  },
];

function Art({ kind }: { kind: "walls" | "risk" | "swipe" }) {
  if (kind === "walls") {
    return (
      <div className="w-full flex items-end gap-1 h-20 px-6" aria-hidden="true">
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
      <span className="chip bg-card">← skip</span>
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
    <div className="fixed inset-0 z-50 bg-night/70 flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Welcome to SnapPerp">
      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -20, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          className="w-full max-w-[400px] bg-ground rounded-[28px] sticker p-5 flex flex-col items-center gap-4 text-center"
        >
          <div className="flex gap-1.5" aria-hidden="true">
            {STEPS.map((_, k) => (
              <span key={k} className={`h-2 rounded-full border border-ink ${k === i ? "w-6 bg-ink" : "w-2 bg-card"}`} />
            ))}
          </div>
          <Teddy size={92} mood={step.mood} />
          <div>
            <h2 className="m-0 font-display font-bold text-[24px] leading-tight">{step.title}</h2>
            <p className="mt-2 mb-0 text-[14px] font-semibold text-muted leading-snug">{step.body}</p>
          </div>
          <Art kind={step.art} />
          <div className="w-full flex gap-2">
            <button onClick={finish} className="h-12 px-4 rounded-[16px] bg-card sticker-sm press font-extrabold text-sm text-muted">
              Skip
            </button>
            <button
              onClick={() => (last ? finish() : setI(i + 1))}
              className="flex-1 h-12 rounded-[16px] bg-lemon sticker press font-display font-bold text-base"
            >
              {last ? "Try a practice snap" : "Next"}
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
