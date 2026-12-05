export type AppTab = "cards" | "live" | "tables" | "wins" | "wallet";

const TABS: Array<{ id: AppTab; label: string; icon: JSX.Element }> = [
  {
    id: "cards",
    label: "Cards",
    icon: (
      <>
        <rect x="4" y="3" width="13" height="17" rx="3" />
        <path d="M19 7v12a2 2 0 0 1-2 2H8" />
      </>
    ),
  },
  {
    id: "live",
    label: "Guard",
    icon: <path d="M3 17l5-6 4 4 8-9" />,
  },
  {
    id: "tables",
    label: "Tables",
    icon: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2.5" />
        <path d="M3 10h18M9 10v10" />
      </>
    ),
  },
  {
    id: "wins",
    label: "Wins",
    icon: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />,
  },
  {
    id: "wallet",
    label: "Den",
    icon: (
      <>
        <rect x="3" y="6" width="18" height="13" rx="3" />
        <path d="M16 12.5h5" />
        <circle cx="16.5" cy="12.5" r="1" fill="currentColor" />
      </>
    ),
  },
];

export default function BottomNav({
  tab,
  setTab,
  liveCount,
  winsCount,
}: {
  tab: AppTab;
  setTab: (t: AppTab) => void;
  liveCount: number;
  winsCount: number;
}) {
  return (
    <nav
      className="fixed left-3 right-3 bottom-3.5 mx-auto max-w-[430px] h-[64px] bg-[#0B2F2A] rounded-[22px] flex items-center justify-around z-30 border-2 border-night dark:border-line/30 lg:hidden"
      style={{ boxShadow: "0 10px 26px rgba(22, 18, 43, 0.34)" }}
      aria-label="Main navigation"
    >
      {TABS.map((t) => {
        const on = tab === t.id;
        return (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            aria-current={on ? "page" : undefined}
            className={`relative flex flex-col items-center gap-0.5 text-[11px] font-extrabold min-w-12 min-h-11 justify-center bg-transparent border-0 transition-transform active:scale-95 ${
              on ? "text-lemon" : "text-[#CFC8F0] hover:text-white"
            }`}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {t.icon}
            </svg>
            {t.label}
            {t.id === "live" && liveCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-long text-ink text-[9.5px] font-black flex items-center justify-center border border-ink">
                {liveCount}
              </span>
            )}
            {t.id === "wins" && winsCount > 0 && tab !== "wins" && (
              <span className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-aqua border border-ink" />
            )}
          </button>
        );
      })}
    </nav>
  );
}
