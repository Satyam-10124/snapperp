// Visual 4-Pot Den Overview + Practice-to-Funded Ladder (3 wins -> $5 Bonus Tier, 5 wins -> Priority /king Seat)
import { motion } from "motion/react";
import { Award, CheckCircle2, ArrowRight, Lock } from "lucide-react";
import HoodieTed, { Pip, TealScene, type TeddyOutfit } from "./HoodieTed";
import type { DbUserProfile } from "../lib/api";

type Pot = {
  key: string;
  name: string;
  sub: string;
  usd: number;
  tint: string;
  cap: number;
  onTap?: () => void;
};

function HoneyPot({ pot, i }: { pot: Pot; i: number }) {
  const fill = Math.max(0.08, Math.min(1, pot.usd / Math.max(1, pot.cap)));
  return (
    <motion.button
      type="button"
      onClick={pot.onTap}
      initial={{ y: 10, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: i * 0.05 }}
      className="flex flex-col items-center gap-1 press"
      aria-label={`${pot.name}: $${pot.usd.toFixed(2)}`}
    >
      <svg width="58" height="62" viewBox="0 0 64 68" aria-hidden="true">
        <defs>
          <clipPath id={`pot-${pot.key}`}>
            <rect x="9" y="18" width="46" height="46" rx="14" />
          </clipPath>
        </defs>
        <rect x="9" y="18" width="46" height="46" rx="14" fill="#FFFFFF" />
        <g clipPath={`url(#pot-${pot.key})`}>
          <rect x="6" y={64 - 46 * fill} width="52" height={46 * fill + 2} fill={pot.tint} />
          <path d={`M6 ${64 - 46 * fill} q6.5 4 13 0 t13 0 t13 0 t13 0`} fill="#FFFFFF" opacity=".35" />
        </g>
        <rect x="9" y="18" width="46" height="46" rx="14" fill="none" stroke="#16122B" strokeWidth="2.6" />
        <rect x="14" y="8" width="36" height="12" rx="4" fill="#C98F5A" stroke="#16122B" strokeWidth="2.6" />
        <path d="M16 30v14" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity=".8" />
      </svg>
      <span className="text-[11px] font-black leading-none">{pot.name}</span>
      <span className="font-mono text-[10.5px] font-bold leading-none">${pot.usd.toFixed(2)}</span>
      <span className="text-[9px] font-extrabold text-muted leading-none">{pot.sub}</span>
    </motion.button>
  );
}

export default function HoneyPots({
  user,
  practiceWinsCount,
  hlUsd,
  lighterUsd,
  walletUsd,
  connected,
  isSponsored = false,
  onConnect,
  onGoCards,
  onOpenAccess,
}: {
  user: DbUserProfile | null;
  practiceWinsCount: number;
  hlUsd: number;
  lighterUsd: number;
  walletUsd: number;
  connected: boolean;
  isSponsored?: boolean;
  onConnect: () => void;
  onGoCards: () => void;
  onOpenAccess?: (sec: "king" | "bonus") => void;
}) {
  const play = user?.paperCash ?? 1000;
  const real = hlUsd + lighterUsd;
  const outfit: TeddyOutfit =
    (user?.xp ?? 0) >= 2000 ? "crown" : (user?.xp ?? 0) >= 800 ? "shades" : "none";

  const pots: Pot[] = [
    { key: "play", name: "Practice", sub: "Simulated", usd: play, tint: "#E4DBFF", cap: 1200, onTap: onGoCards },
    { key: "hl", name: "Hyperliquid", sub: "$0.02 exit", usd: hlUsd, tint: "#97FCE4", cap: Math.max(25, real), onTap: connected ? onGoCards : onConnect },
    { key: "lt", name: "Lighter", sub: "0% fees", usd: lighterUsd, tint: "#3DDC97", cap: Math.max(25, real), onTap: connected ? onGoCards : onConnect },
    { key: "wallet", name: "Wallet", sub: "Base + Arb", usd: walletUsd, tint: "#FFE45C", cap: Math.max(25, walletUsd + real), onTap: connected ? onGoCards : onConnect },
  ];

  const tier1Unlocked = practiceWinsCount >= 3;
  const tier2Unlocked = practiceWinsCount >= 5;
  const pct = Math.min(100, Math.round((practiceWinsCount / 5) * 100));

  return (
    <div className="w-full flex flex-col gap-3">
      {/* Deep-Teal 4-Pot Den Card */}
      <div className="relative rounded-[26px] border-[2.5px] border-ink overflow-hidden shadow-[4px_4px_0_#16122b]">
        <TealScene cx={0.75} cy={0.4} rings={8} />
        <div className="relative px-4 pt-4 pb-3 text-[#F2FFFB]">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-display font-bold text-[20px] leading-tight">
                {isSponsored ? "Sponsored Vault Den" : "Your Balances"}
              </div>
              <div className="text-[11.5px] font-extrabold text-[#97FCE4]">
                {user?.handle || "Trader"} · unified across 4 venues
              </div>
              <div className="mt-2 font-display font-bold text-[32px] leading-none text-[#FFE45C]">
                ${(real + walletUsd).toFixed(2)}
              </div>
              <div className="text-[11px] font-extrabold text-[#BFEFE3] mt-0.5">
                live USDC · plus ${play.toFixed(0)} simulated
              </div>
            </div>
            <div className="-mr-1 -mt-1 bob">
              <HoodieTed pose="sit" size={96} outfit={outfit} />
            </div>
          </div>
        </div>

        <div className="relative mx-3 mb-3 rounded-[20px] bg-white text-[#16122B] border-2 border-ink px-2 pt-3 pb-2 grid grid-cols-4 gap-1">
          {pots.map((p, i) => (
            <HoneyPot key={p.key} pot={p} i={i} />
          ))}
        </div>

        {/* Practice-to-Funded Ladder */}
        <div className="relative mx-3 mb-3 rounded-[18px] bg-[#0F3D36] border-2 border-[#97FCE4]/60 p-3 text-[#E9FFF9] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Pip size={28} />
              <div>
                <div className="text-[12px] font-black flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-[#FFE45C]" /> Practice-to-Funded Ladder
                </div>
                <div className="text-[10.5px] font-bold text-[#97FCE4]">
                  {tier2Unlocked
                    ? "Both reward tiers unlocked — claim your funded tier now."
                    : tier1Unlocked
                      ? "Tier 1 ($5 Bonus) unlocked! 2 more wins for Priority /king Seat."
                      : `${3 - practiceWinsCount} more disciplined Practice win${3 - practiceWinsCount === 1 ? "" : "s"} to unlock $5 Bonus tier.`}
                </div>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[#FFE45C] shrink-0">
              {Math.min(practiceWinsCount, 5)}/5
            </span>
          </div>

          <div className="h-2 rounded-full bg-[#0A2B26] overflow-hidden border border-[#97FCE4]/40">
            <div className="h-full bg-[#3DDC97] transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[10.5px] font-extrabold">
            <button
              type="button"
              onClick={() => onOpenAccess?.("bonus")}
              className={`rounded-xl px-2.5 py-1.5 border text-left flex items-center justify-between gap-1 press ${
                tier1Unlocked
                  ? "bg-[#FFE45C] text-[#16122B] border-[#16122B]"
                  : "bg-[#0A2B26]/80 text-[#BFEFE3] border-[#97FCE4]/30"
              }`}
            >
              <span>
                3 Wins · $5 Bonus
              </span>
              {tier1Unlocked ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3 h-3 shrink-0" />}
            </button>

            <button
              type="button"
              onClick={() => onOpenAccess?.("king")}
              className={`rounded-xl px-2.5 py-1.5 border text-left flex items-center justify-between gap-1 press ${
                tier2Unlocked
                  ? "bg-[#3DDC97] text-[#16122B] border-[#16122B]"
                  : "bg-[#0A2B26]/80 text-[#BFEFE3] border-[#97FCE4]/30"
              }`}
            >
              <span>
                5 Wins · /king Seat
              </span>
              {tier2Unlocked ? <ArrowRight className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3 h-3 shrink-0" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
