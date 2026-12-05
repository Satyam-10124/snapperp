// Home "Today" strip (daily goal + streak calendar) and the weekly league card.
// Streak and league numbers come from the server; the calendar dots are your own closed snaps.
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import type { DbSnapRecord, DbUserProfile, LeagueView } from "../lib/api";
import { fetchLeague } from "../lib/api";
import { QuestHUD } from "./GameHUD";

const localDay = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const addDays = (n: number) => localDay(Date.now() + n * 86_400_000);

/** Streak still alive? Active today/yesterday, or the day before with this week's freeze unused. */
export function liveDayStreak(u: DbUserProfile | null): number {
  if (!u?.dayStreak || !u.lastActiveDay) return 0;
  if (u.lastActiveDay >= addDays(-1)) return u.dayStreak;
  if (u.lastActiveDay === addDays(-2) && u.freezeAvailable) return u.dayStreak;
  return 0;
}

export function StreakCalendar({ user, closed }: { user: DbUserProfile | null; closed: DbSnapRecord[] }) {
  const active = new Set(closed.filter((s) => s.closedAt).map((s) => localDay(s.closedAt!)));
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = addDays(i - 6);
    const d = new Date(Date.now() + (i - 6) * 86_400_000);
    return { key, label: "SMTWTFS"[d.getDay()], today: i === 6, on: active.has(key), frozen: user?.freezeDay === key };
  });
  const streak = liveDayStreak(user);
  const todayDone = days[6].on;
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex gap-1" aria-label="Last 7 days">
        {days.map((d, i) => (
          <div key={d.key} className="flex flex-col items-center gap-0.5">
            <span
              title={d.frozen ? "Freeze saved this day" : d.on ? "Traded" : d.today ? "Today" : "Missed"}
              className={`w-[22px] h-[22px] rounded-full flex items-center justify-center text-[11px] border-2 ${
                d.on
                  ? "bg-lemon border-ink flame-pop"
                  : d.frozen
                    ? "bg-ice border-ink"
                    : d.today
                      ? "bg-card border-ink border-dashed"
                      : "bg-ground border-ink/15"
              }`}
              style={d.on ? { animationDelay: `${i * 40}ms` } : undefined}
            >
              {d.on ? "🔥" : d.frozen ? "🧊" : ""}
            </span>
            <span className={`text-[9px] font-black ${d.today ? "text-ink" : "text-muted"}`}>{d.label}</span>
          </div>
        ))}
      </div>
      <div className="min-w-0 flex-1 text-right">
        <div className="font-display font-bold text-[14px] leading-tight">
          {streak > 0 ? `${streak}-day streak` : "Start a streak"}
        </div>
        <div className="text-[10.5px] font-extrabold text-muted truncate">
          {!todayDone && streak > 0
            ? "Close 1 snap today to keep it"
            : user?.freezeAvailable
              ? "🧊 1 freeze ready this week"
              : "Freeze used this week"}
        </div>
      </div>
    </div>
  );
}

/** Home strip: daily goal + quests on top, 7-day flame calendar below. */
export function TodayStrip({
  user,
  closed,
  allClosed,
  streak,
}: {
  user: DbUserProfile | null;
  closed: DbSnapRecord[];
  allClosed: DbSnapRecord[];
  streak: number;
}) {
  return (
    <div className="bg-card rounded-[18px] border-2 border-ink shadow-[3px_3px_0_rgb(var(--c-shadow))] px-2.5 py-1.5 flex flex-col gap-1.5">
      <QuestHUD closed={closed} streak={streak} bare />
      <div className="border-t-2 border-dashed border-ink/10 pt-1.5">
        <StreakCalendar user={user} closed={allClosed} />
      </div>
    </div>
  );
}

const TIER_STYLE = ["bg-peach", "bg-[#F2C28B]", "bg-[#E3E7EC]", "bg-lemon", "bg-aqua"];
const TIER_ICON = ["🍯", "🥉", "🥈", "🥇", "💎"];

function endsIn(ts: number) {
  const ms = Math.max(0, ts - Date.now());
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  return d > 0 ? `${d}d ${h}h` : `${h}h ${Math.floor((ms % 3_600_000) / 60_000)}m`;
}

export function LeagueCard({ refreshKey }: { refreshKey: number }) {
  const [league, setLeague] = useState<LeagueView | null>(null);
  useEffect(() => {
    let live = true;
    fetchLeague().then((l) => live && setLeague(l));
    return () => {
      live = false;
    };
  }, [refreshKey]);
  if (!league) return null;
  const tier = league.tier;
  const rows = league.rows;
  const meIdx = rows.findIndex((r) => r.me);
  const shown = rows.length <= 10 ? rows : [...rows.slice(0, 8), ...(meIdx >= 8 ? [rows[meIdx]] : rows.slice(8, 9))];

  return (
    <div className="bg-card rounded-blob sticker p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className={`w-11 h-11 rounded-[14px] border-2 border-ink flex items-center justify-center text-[22px] ${TIER_STYLE[tier]}`}>
            {TIER_ICON[tier]}
          </span>
          <div>
            <div className="font-display font-bold text-[18px] leading-tight">{league.tierName} league</div>
            <div className="text-[11px] font-extrabold text-muted">Practice · ends in {endsIn(league.endsAt)}</div>
          </div>
        </div>
        <div className="flex gap-0.5" aria-label="League tiers">
          {league.tiers.map((t, i) => (
            <span key={t} title={t} className={`w-2.5 h-2.5 rounded-full border border-ink ${i <= tier ? TIER_STYLE[i] : "bg-ground"}`} />
          ))}
        </div>
      </div>

      {!league.joined ? (
        <div className="rounded-[16px] border-2 border-dashed border-ink/25 p-3 text-center text-[12.5px] font-extrabold text-muted">
          Close a practice snap to join this week's league. 20 cubs per league, top 5 move up.
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {shown.map((r) => {
            const promo = league.promoteTop && r.rank <= league.promoteTop;
            const demo = league.demoteBottom && r.rank > rows.length - league.demoteBottom;
            return (
              <motion.div
                key={r.id}
                layout
                className={`flex items-center gap-2 rounded-[12px] px-2.5 py-1.5 border-2 ${
                  r.me ? "border-ink bg-lemon" : "border-transparent"
                } ${promo && !r.me ? "bg-long-tint" : ""} ${demo && !r.me ? "bg-short-tint" : ""}`}
              >
                <span className="w-5 text-[12px] font-black text-muted text-right">{r.rank}</span>
                <span className="flex-1 min-w-0 truncate text-[13px] font-extrabold">
                  {r.handle}
                  {r.me && " (you)"}
                </span>
                <span className="text-[10.5px] font-bold text-muted">{r.trades} snaps</span>
                <span className="w-14 text-right font-mono text-[12px] font-bold">{r.points >= 0 ? "+" : ""}{r.points.toFixed(1)}R</span>
              </motion.div>
            );
          })}
          <div className="flex justify-between text-[10.5px] font-extrabold text-muted pt-1">
            <span>🟩 Top {league.promoteTop || 0} move up</span>
            <span>Points = R per snap (−1 to +3)</span>
          </div>
        </div>
      )}
    </div>
  );
}
