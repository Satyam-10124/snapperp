// "Your den": every balance in one place, drawn as honey pots. Real numbers only.
// Practice play money, Hyperliquid, Lighter and wallet USDC (Base + Arbitrum), plus the one next step that matters.
import { motion } from "motion/react";
import HoodieTed, { Pip, TealScene } from "./HoodieTed";
import type { DbSnapRecord, DbUserProfile } from "../lib/api";
import type { TeddyOutfit } from "./Teddy";
import { StreakCalendar } from "./TodayBits";
import { QuestHUD } from "./GameHUD";

type Pot = { key: string; name: string; sub: string; usd: number; tint: string; cap: number; onTap?: () => void };

function HoneyPot({ pot, i }: { pot: Pot; i: number }) {
  const fill = Math.max(0.06, Math.min(1, pot.usd / Math.max(1, pot.cap)));
  return (
    <motion.button
      type="button"
      onClick={pot.onTap}
      initial={{ y: 12, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: i * 0.06 }}
      className="flex flex-col items-center gap-1 press"
      aria-label={`${pot.name}: $${pot.usd.toFixed(2)}`}
    >
      <svg width="64" height="68" viewBox="0 0 64 68" aria-hidden="true">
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
      <span className="text-[11.5px] font-black leading-none">{pot.name}</span>
      <span className="font-mono text-[11px] font-bold leading-none">${pot.usd.toFixed(2)}</span>
      <span className="text-[9.5px] font-extrabold text-muted leading-none">{pot.sub}</span>
    </motion.button>
  );
}

export default function HoneyPots({
  user,
  closed,
  outfit,
  hlUsd,
  lighterUsd,
  walletUsd,
  connected,
  mode,
  onConnect,
  onFund,
  onPractice,
}: {
  user: DbUserProfile | null;
  closed: DbSnapRecord[];
  outfit: TeddyOutfit;
  hlUsd: number;
  lighterUsd: number;
  walletUsd: number;
  connected: boolean;
  mode: "PAPER" | "LIVE";
  onConnect: () => void;
  onFund: () => void;
  onPractice: () => void;
}) {
  const play = user?.paperCash ?? 1000;
  const real = hlUsd + lighterUsd;
  const pots: Pot[] = [
    { key: "play", name: "Practice", sub: "play money", usd: play, tint: "#E4DBFF", cap: 1200, onTap: onPractice },
    { key: "hl", name: "Hyperliquid", sub: "1-tap perps", usd: hlUsd, tint: "#97FCE4", cap: Math.max(50, real), onTap: connected ? onFund : onConnect },
    { key: "lt", name: "Lighter", sub: "0% fees", usd: lighterUsd, tint: "#3DDC97", cap: Math.max(50, real), onTap: connected ? onFund : onConnect },
    { key: "wallet", name: "Wallet", sub: "Base + Arb USDC", usd: walletUsd, tint: "#FFE45C", cap: Math.max(50, walletUsd + real), onTap: connected ? onFund : onConnect },
  ];
  const next = !connected
    ? { text: "Connect a wallet to see your real pots", cta: "Connect", act: onConnect }
    : real < 1 && walletUsd >= 1
      ? { text: `You have $${walletUsd.toFixed(2)} waiting in your wallet`, cta: "Move to a pot", act: onFund }
      : real < 1
        ? { text: "Real pots are empty. Practice is still free.", cta: "Practice", act: onPractice }
        : { text: `$${real.toFixed(2)} ready to trade`, cta: mode === "LIVE" ? "Find a wall" : "Open real desk", act: onPractice };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative rounded-[26px] border-[2.5px] border-ink overflow-hidden shadow-[4px_4px_0_rgb(var(--c-shadow))]">
        <TealScene cx={0.75} cy={0.4} rings={8} />
        <div className="relative px-4 pt-4 pb-3 text-[#F2FFFB]">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-display font-bold text-[22px] leading-tight">Your den</div>
              <div className="text-[12px] font-extrabold text-[#97FCE4]">{user?.handle || "cub"} · all your pots in one place</div>
              <div className="mt-2 font-display font-bold text-[34px] leading-none text-[#FFE45C]">${(real + walletUsd).toFixed(2)}</div>
              <div className="text-[11.5px] font-extrabold text-[#BFEFE3]">real money · plus ${play.toFixed(0)} practice</div>
            </div>
            <div className="-mr-1 -mt-1 bob">
              <HoodieTed pose="sit" size={104} outfit={outfit} />
            </div>
          </div>
        </div>
        <div className="relative mx-3 mb-3 rounded-[20px] bg-card text-[#16122B] border-2 border-ink px-2 pt-3 pb-2 grid grid-cols-4 gap-1">
          {pots.map((p, i) => (
            <HoneyPot key={p.key} pot={p} i={i} />
          ))}
        </div>
        <div className="relative mx-3 mb-3 flex items-center gap-2 rounded-[16px] bg-[#0F3D36] border-2 border-[#97FCE4]/60 px-3 py-2 text-[#E9FFF9]">
          <Pip size={30} />
          <span className="flex-1 text-[12px] font-extrabold">{next.text}</span>
          <button type="button" onClick={next.act} className="rounded-full bg-[#FFE45C] text-[#16122B] border-2 border-[#16122B] px-3 py-1 text-[12px] font-black press">
            {next.cta}
          </button>
        </div>
      </div>

      <div className="rounded-[22px] bg-card border-[2.5px] border-ink shadow-[4px_4px_0_rgb(var(--c-shadow))] p-3 flex flex-col gap-2.5">
        <QuestHUD closed={closed.filter((s) => s.mode === mode)} streak={user?.streak ?? 0} bare />
        <div className="border-t-2 border-dashed border-ink/10 pt-2">
          <StreakCalendar user={user} closed={closed} />
        </div>
      </div>
    </div>
  );
}
