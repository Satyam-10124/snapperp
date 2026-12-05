// 3-step deep-teal welcome onboarding featuring Hoodie Ted & Pip (shown on first visit only).
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import HoodieTed, { Pip, TealScene, type TedPose } from "./HoodieTed";

const KEY = "snapperp_onboarded_v62";

export function needsOnboarding(): boolean {
  try {
    return !localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

const STEPS: Array<{
  pose: TedPose;
  kicker: string;
  title: string;
  body: string;
  art: "walls" | "risk" | "swipe";
}> = [
  {
    pose: "detect",
    kicker: "Meet Ted.",
    title: "He reads the walls.",
    body: "Large buyers and sellers leave liquidity walls in live order books. Ted scans 45 Crypto, Gold, and 24/7 US Stock markets across 5 venues and surfaces the cleanest setups.",
    art: "walls",
  },
  {
    pose: "phone",
    kicker: "Fix your max loss.",
    title: "Stops attach automatically.",
    body: "Pick your exact USD risk per trade. SnapPerp sizes the position, attaches an exchange Stop & Target (~2.25R), and ratchets your stop to Breakeven+ when price moves in your favor.",
    art: "risk",
  },
  {
    pose: "win",
    kicker: "Practice to Funded.",
    title: "Zero fees on Lighter.",
    body: "Start free with $1,000 simulated USDC. Complete 3 disciplined practice wins to unlock your $5.00 self-custody bonus tier, or connect your wallet to trade live with 0.00% fees.",
    art: "swipe",
  },
];

function Art({ kind }: { kind: "walls" | "risk" | "swipe" }) {
  if (kind === "walls") {
    return (
      <div className="w-full flex items-end gap-1.5 h-14 px-6" aria-hidden="true">
        {[32, 48, 92, 42, 28, 22, 36, 54, 24].map((h, i) => (
          <div
            key={i}
            className={`flex-1 rounded-t-md border-2 border-[#16122B] ${i < 5 ? "bg-long" : "bg-short"}`}
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
    );
  }
  if (kind === "risk") {
    return (
      <div className="w-full grid grid-cols-2 gap-2 px-4" aria-hidden="true">
        <div className="rounded-2xl border-2 border-[#16122B] bg-short-tint p-2.5 text-center text-[#16122B]">
          <div className="text-[11px] font-extrabold text-short-ink">Max Loss</div>
          <div className="font-display font-bold text-2xl">-$2.00</div>
        </div>
        <div className="rounded-2xl border-2 border-[#16122B] bg-long-tint p-2.5 text-center text-[#16122B]">
          <div className="text-[11px] font-extrabold text-long-ink">Target (2.25R)</div>
          <div className="font-display font-bold text-2xl">+$4.50</div>
        </div>
      </div>
    );
  }
  return (
    <div className="w-full flex items-center justify-center gap-3" aria-hidden="true">
      <span className="chip bg-white text-[#16122B]">Skip</span>
      <motion.div
        className="w-20 h-24 rounded-[16px] bg-white border-2 border-[#16122B] shadow-[3px_3px_0_#16122B]"
        animate={{ x: [0, 22, 0], rotate: [0, 5, 0] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      />
      <span className="chip bg-long text-[#16122B]">Snap</span>
    </div>
  );
}

export default function Onboarding({
  onDone,
  onConnectWallet,
}: {
  onDone: () => void;
  onConnectWallet: () => void;
}) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  const finish = (openWallet = false) => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // ignore
    }
    onDone();
    if (openWallet) onConnectWallet();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to SnapPerp"
    >
      <TealScene cx={0.5} cy={0.3} rings={9} />
      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          initial={{ x: 36, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -36, opacity: 0 }}
          transition={{ type: "spring", stiffness: 350, damping: 30 }}
          className="relative w-full max-w-[400px] h-full max-h-[820px] px-6 pt-5 pb-7 flex flex-col gap-3.5 text-[#F2FFFB]"
        >
          <div className="flex items-center justify-between">
            <div className="flex gap-1.5" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
              {STEPS.map((_, k) => (
                <span
                  key={k}
                  className={`h-2 rounded-full transition-all ${
                    k === i ? "w-7 bg-[#FFE45C]" : "w-2 bg-[#97FCE4]/40"
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => finish(false)}
              className="text-[#97FCE4] text-[13px] font-black px-2 py-1"
            >
              Skip
            </button>
          </div>

          <div className="relative flex-1 min-h-[190px] flex items-end justify-center">
            {i === 2 && (
              <div className="absolute right-6 top-4 bob">
                <Pip size={50} />
              </div>
            )}
            <HoodieTed pose={step.pose} size={196} />
          </div>

          <div>
            <h2 className="m-0 font-display font-bold text-[30px] leading-[1.06]">
              {step.kicker}
              <br />
              <span className="text-[#FFE45C]">{step.title}</span>
            </h2>
            <p className="mt-2.5 mb-0 text-[14px] font-bold text-[#BFEFE3] leading-relaxed">
              {step.body}
            </p>
          </div>

          <div className="rounded-[20px] bg-[#0F3D36] border-2 border-[#97FCE4]/60 py-3">
            <Art kind={step.art} />
          </div>

          <button
            type="button"
            onClick={() => (last ? finish(false) : setI(i + 1))}
            className="h-13 py-3 rounded-[18px] bg-[#FFE45C] text-[#16122B] border-[2.5px] border-[#16122B] shadow-[4px_4px_0_#97FCE4] press font-display font-bold text-[17px]"
          >
            {last ? "Start with $1,000 play money" : "Next"}
          </button>

          {last && (
            <button
              type="button"
              onClick={() => finish(true)}
              className="text-center text-xs font-extrabold text-[#97FCE4] underline py-1"
            >
              I already trade — connect wallet
            </button>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
