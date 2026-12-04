"use client";
import {
  useId,
  useState,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  type MouseEvent,
} from "react";
import {
  ArrowDownRight,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Flame,
  Gift,
  LayoutDashboard,
  Lock,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  Trophy,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import "@fontsource-variable/manrope";
import { buildScalpPlan, type ComputedScalpPlan, type MarketWallSnapshot } from "@/lib/wall-scanner";
import {
  BUILDER_ADDRESS,
  BUILDER_FEE_BPS,
  DEFAULT_REFERRAL_CODE,
  LIGHTER_REF_URL,
  type LiveHlAccountState,
  type LiveHlPosition,
} from "@/lib/hyperliquid";
import {
  getLevelInfo,
  type ClosedScalpRecord,
  type PaperPortfolioState,
  type PaperPosition,
} from "@/lib/paper-engine";
import { downloadReceiptPng, openXShareForTrade, renderReceiptDataUrl } from "@/lib/receipt-card";

export interface GlassyDashboardProps {
  backgroundImage?: string;
  backgroundCredit?: { label: string; href: string };
  workspaceName?: string;
  panelFrost?: number;
  initialTheme?: "light" | "dark";
  mode: "PAPER" | "LIVE";
  onModeChange: (mode: "PAPER" | "LIVE") => void;
  markets: MarketWallSnapshot[];
  mids: Record<string, number>;
  updatedAt: string;
  refreshing: boolean;
  onRefresh: () => void;
  riskUsd: number;
  onRiskChange: (risk: number) => void;
  paper: PaperPortfolioState;
  onResetPaper: () => void;
  hlAccount: LiveHlAccountState | null;
  walletBusy: boolean;
  onConnectWallet: () => void;
  onApproveBuilder: () => void;
  onBindReferrer: (code: string) => void;
  onSnapScalp: (plan: ComputedScalpPlan) => Promise<void>;
  onClosePaper: (pos: PaperPosition) => void;
  onLockPaperBe: (posId: string) => void;
  onCloseLive: (pos: LiveHlPosition) => Promise<void>;
  onLockLiveBe: (pos: LiveHlPosition) => Promise<void>;
  latestReceipt: ClosedScalpRecord | null;
  onDismissReceipt: () => void;
  statusBanner: { tone: "teal" | "coral"; text: string } | null;
  onClearBanner: () => void;
  incomingRef: string;
}

const studioPhoto =
  "https://cdn.21st.dev/assets/mirror/ea/ea9270b3b7246283219ac52fa77a1213e9d1efb285d76348d3620609ba6cefa7.jpg";
const fallbackUnsplash =
  "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=2000&q=80";

const dashboardStyles = `
.gd-app {
  --gd-ink: #25201e;
  --gd-muted: #4a3d36;
  --gd-line: rgb(74 49 33 / 15%);
  --gd-grid: rgb(74 49 33 / 19%);
  --gd-rim: rgb(255 253 246 / 54%);
  --gd-edge-light: rgb(255 254 247 / 84%);
  --gd-edge-shade: rgb(57 40 28 / 19%);
  --gd-gloss: rgb(255 251 242 / 48%);
  --gd-frame: rgb(247 234 219 / 26%);
  --gd-rail: rgb(241 222 206 / 52%);
  --gd-card: rgb(250 242 232 / 52%);
  --gd-card-light: rgb(255 251 245 / 38%);
  --gd-raised: rgb(255 249 243 / 84%);
  --gd-inner: rgb(255 250 245 / 42%);
  --gd-surface: #f6ece2;
  --gd-track: rgb(81 49 32 / 14%);
  --gd-primary: #261e1b;
  --gd-primary-ink: #fffaf5;
  --gd-pick: #fff9f3;
  --gd-pick-ink: #241b17;
  --gd-coral: #a83c26;
  --gd-teal: #096852;
  --gd-ochre: #9b6400;
  --gd-graph-ink: #40332d;
  --gd-focus: #194b48;
  --gd-dark-shadow: 35 21 14;
  inline-size: 100%;
  min-inline-size: 0;
  flex: 1 1 100%;
  position: relative;
  isolation: isolate;
  min-block-size: 100svh;
  background: #ab8e76;
  color: var(--gd-ink);
  color-scheme: light;
  font-family: "Manrope Variable", Manrope, system-ui, sans-serif;
  font-size: 13px;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
}
.gd-app[data-theme="dark"] {
  --gd-ink: #fff6e9;
  --gd-muted: #e5d5c7;
  --gd-line: rgb(243 221 198 / 19%);
  --gd-grid: rgb(243 221 198 / 19%);
  --gd-rim: rgb(255 236 212 / 31%);
  --gd-edge-light: rgb(255 242 225 / 49%);
  --gd-edge-shade: rgb(11 6 5 / 30%);
  --gd-gloss: rgb(255 237 213 / 13%);
  --gd-frame: rgb(42 31 29 / 55%);
  --gd-rail: rgb(45 32 30 / 62%);
  --gd-card: rgb(47 36 34 / 56%);
  --gd-card-light: rgb(106 88 81 / 30%);
  --gd-raised: rgb(80 67 61 / 84%);
  --gd-inner: rgb(78 61 56 / 52%);
  --gd-surface: #3b302c;
  --gd-track: rgb(245 226 212 / 16%);
  --gd-primary: #f3ddca;
  --gd-primary-ink: #231a16;
  --gd-pick: #f9eee0;
  --gd-pick-ink: #241b17;
  --gd-coral: #ff9177;
  --gd-teal: #75dac0;
  --gd-ochre: #f1be58;
  --gd-graph-ink: #e7d9cd;
  --gd-focus: #f9bf9b;
  --gd-dark-shadow: 10 4 3;
  background: #40322b;
  color-scheme: dark;
}
.gd-app *, .gd-app *::before, .gd-app *::after { box-sizing: border-box; }
.gd-app :where(button, input, select) { color: inherit; font: inherit; }
.gd-app :where(button, a, input, select):focus-visible { outline: 2px solid var(--gd-focus); outline-offset: 3px; }
.gd-app a { color: inherit; text-decoration: none; }
.gd-app button { cursor: pointer; }
.gd-app button:disabled { opacity: 0.55; cursor: not-allowed; }
.gd-app :where(h1, h2, h3, p, figure) { margin: 0; }
.gd-app svg { flex: none; }
.gd-sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.gd-background, .gd-app::before {
  position: fixed; z-index: -2; inset: 0; inline-size: 100%; block-size: 100%; pointer-events: none;
}
.gd-background { object-fit: cover; object-position: center 60%; filter: sepia(.22) saturate(.78) brightness(.86); }
.gd-app::before {
  content: ""; z-index: -1;
  background:
    linear-gradient(116deg, rgb(73 48 37 / 35%), transparent 43%, rgb(162 101 63 / 24%) 76%, transparent 100%),
    linear-gradient(0deg, rgb(53 33 25 / 34%), transparent 58%);
}
.gd-app[data-theme="dark"] .gd-background { filter: sepia(.15) saturate(.75) brightness(.61); }
.gd-surround { inline-size: min(calc(100% - 100px), 1380px); margin-inline: auto; padding-block: 22px 10px; }
.gd-top, .gd-dock {
  border: 1px solid var(--gd-rim);
  background: linear-gradient(165deg, var(--gd-gloss), transparent 32% 73%, var(--gd-gloss)), var(--gd-rail);
  box-shadow:
    inset 1px 1px 1px var(--gd-edge-light),
    inset -1px -1px 1px var(--gd-edge-shade),
    inset 0 -2px 5px var(--gd-gloss),
    0 7px 20px rgb(var(--gd-dark-shadow) / 17%);
  backdrop-filter: blur(15px) saturate(1.35);
  -webkit-backdrop-filter: blur(15px) saturate(1.35);
}
.gd-top {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 380px) minmax(0, 1fr);
  align-items: center; gap: 10px; min-block-size: 60px; border-radius: 999px; padding: 6px 9px 6px 13px;
}
.gd-brand { display: flex; align-items: center; gap: 10px; min-inline-size: 0; }
.gd-logo {
  inline-size: 36px; block-size: 36px; display: grid; place-items: center;
  border-radius: 50%; background: var(--gd-pick); color: var(--gd-pick-ink);
  box-shadow: inset 0 0 0 1px var(--gd-gloss), 0 2px 7px rgb(var(--gd-dark-shadow) / 12%);
}
.gd-logo svg { width: 19px; height: 19px; }
.gd-brand strong { display: block; font-size: 12.5px; letter-spacing: .16em; line-height: 1.1; font-weight: 860; }
.gd-brand small { display: block; margin-block-start: 3px; font-size: 10px; color: var(--gd-muted); }
.gd-ask {
  display: flex; align-items: center; gap: 10px; min-block-size: 42px; max-inline-size: 100%;
  border: 1px solid var(--gd-line); border-radius: 999px; background: var(--gd-inner);
  box-shadow: inset 0 1px 0 var(--gd-gloss); padding: 4px 13px 4px 9px; text-align: start;
}
.gd-ask:hover, .gd-icon-button:hover { background: var(--gd-raised); }
.gd-orb {
  flex: none; inline-size: 24px; block-size: 24px; border-radius: 50%;
  background:
    radial-gradient(ellipse at 32% 24%, #faf7fe 5%, #72ecf1 25%, transparent 58%),
    radial-gradient(ellipse at 67% 54%, #e1b7f9, #815add 55%, #353467 79%);
  box-shadow: inset 0 0 0 .75px rgb(246 245 255 / 75%), inset 0 -2px 5px #604db4, 0 2px 8px rgb(71 46 113 / 35%);
}
.gd-prompt { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 12px; font-weight: 750; }
.gd-ask-search { margin-inline-start: auto; width: 14px; height: 14px; color: var(--gd-muted); }
.gd-top-actions { display: flex; justify-content: flex-end; align-items: center; gap: 6px; }
.gd-icon-button {
  position: relative; min-inline-size: 40px; min-block-size: 40px; display: inline-grid; place-items: center;
  border-radius: 999px; border: 1px solid var(--gd-line); padding: 0; background: var(--gd-inner);
}
.gd-icon-button svg { width: 16px; height: 16px; stroke-width: 1.85; }
.gd-notices i {
  position: absolute; block-size: 6px; inline-size: 6px; inset: 8px 8px auto auto; border-radius: 50%;
  background: var(--gd-coral); box-shadow: 0 0 0 2px var(--gd-surface);
}
.gd-stage-wrap { position: relative; margin-block: 11px 0; }
.gd-stage {
  color: var(--gd-ink); border: 1px solid var(--gd-rim); border-radius: 34px;
  background: linear-gradient(148deg, var(--gd-gloss), transparent 19% 77%, color-mix(in srgb, var(--gd-gloss) 48%, transparent)), var(--gd-frame);
  box-shadow:
    inset 1px 1px 1px var(--gd-edge-light),
    inset -1px -1px 1px var(--gd-edge-shade),
    inset 0 0 7px var(--gd-gloss),
    0 1px 3px rgb(var(--gd-dark-shadow) / 17%),
    0 22px 72px rgb(var(--gd-dark-shadow) / 22%);
  backdrop-filter: blur(var(--gd-panel-frost, 14px)) saturate(1.24);
  -webkit-backdrop-filter: blur(var(--gd-panel-frost, 14px)) saturate(1.24);
}
.gd-stage-scroll {
  block-size: max(610px, min(880px, calc(100svh - 160px)));
  overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--gd-line) transparent;
  border-radius: inherit; padding: clamp(19px, 2.15vw, 34px) clamp(24px, 3vw, 46px) 44px;
}
.gd-view-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px 20px; margin-block-end: 18px; }
.gd-view-head h1 { font-size: clamp(28px, 3.2vw, 46px); font-weight: 780; line-height: 1.03; letter-spacing: -.058em; }
.gd-view-head p { color: var(--gd-muted); font-size: 13px; margin-block-start: 7px; }
.gd-view-actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 7px; }
.gd-period {
  display: inline-flex; align-items: center; padding: 3px; border-radius: 999px;
  border: 1px solid var(--gd-rim); background: var(--gd-inner); box-shadow: inset 0 1px 0 var(--gd-gloss);
}
.gd-period button {
  min-block-size: 34px; min-inline-size: 48px; border: 0; border-radius: 999px; background: transparent;
  padding: 0 11px; font-size: 11px; font-weight: 780; white-space: nowrap;
}
.gd-period button[aria-pressed="true"] { background: var(--gd-primary); color: var(--gd-primary-ink); }
.gd-period button[aria-pressed="false"]:hover { background: var(--gd-inner); }
.gd-primary, .gd-secondary, .gd-teal-btn, .gd-coral-btn {
  display: inline-flex; justify-content: center; align-items: center; gap: 7px;
  min-block-size: 39px; padding: 7px 13px;
  font-size: 11.5px; font-weight: 800; line-height: 1.2; border-radius: 999px; border: 1px solid transparent;
}
.gd-primary { background: var(--gd-primary); color: var(--gd-primary-ink); }
.gd-secondary { background: var(--gd-raised); border-color: var(--gd-rim); color: var(--gd-ink); }
.gd-teal-btn { background: linear-gradient(145deg, #1b7863, #0b5142); color: #fff; border-color: rgb(185 245 228 / 38%); }
.gd-coral-btn { background: linear-gradient(145deg, #c14b33, #8f2d1b); color: #fff; border-color: rgb(255 204 190 / 35%); }
.gd-primary:hover, .gd-teal-btn:hover, .gd-coral-btn:hover { filter: brightness(1.09); }
.gd-secondary:hover { background: var(--gd-surface); }
.gd-primary svg, .gd-secondary svg, .gd-teal-btn svg, .gd-coral-btn svg { width: 14px; height: 14px; }
.gd-content { min-inline-size: 0; }
.gd-analytics, .gd-command-grid, .gd-summary, .gd-metric-grid, .gd-analytics-grid { display: grid; gap: 12px; }
.gd-command-grid { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); align-items: stretch; }
.gd-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 7px; }
.gd-analytics-grid { grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); }
.gd-metric-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.gd-panel, .gd-metric, .gd-summary {
  min-inline-size: 0; border: 1px solid var(--gd-rim); border-radius: 20px;
  background: linear-gradient(144deg, var(--gd-card-light), transparent 66%), var(--gd-card);
  box-shadow: inset 0 1px 1px var(--gd-edge-light), inset 0 -1px 1px var(--gd-edge-shade), 0 6px 18px rgb(var(--gd-dark-shadow) / 9%);
}
.gd-summary { background: var(--gd-inner); }
.gd-summary .gd-metric { border-radius: 15px; }
.gd-panel { padding: 15px 16px; }
.gd-panel-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 7px 12px; margin-block-end: 12px; }
.gd-panel-head h2 { font-size: 14.5px; font-weight: 820; letter-spacing: -.024em; }
.gd-panel-head p { font-size: 11px; color: var(--gd-muted); margin-block-start: 3px; }
.gd-metric { display: flex; flex-direction: column; justify-content: space-between; min-block-size: 108px; padding: 11px 12px; }
.gd-metric[data-tone="teal"] {
  --gd-coral: #ffc8b8; --gd-teal: #b8f1dd; --gd-muted: #e4f5ef; color: #fff;
  border-color: rgb(196 248 231 / 55%);
  background: radial-gradient(ellipse at 5% -20%, #3a9381, transparent 68%), linear-gradient(145deg, #1e7461, #08443a);
  box-shadow: inset 0 1px 2px rgb(214 252 240 / 45%), 0 6px 14px rgb(19 78 64 / 17%);
}
.gd-metric-head { display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 11px; font-weight: 760; }
.gd-metric-icon, .gd-list-icon {
  display: grid; place-items: center; flex: none; inline-size: 28px; block-size: 28px; border-radius: 10px;
  background: var(--gd-inner); box-shadow: inset 0 1px 0 var(--gd-gloss);
}
.gd-metric-icon svg, .gd-list-icon svg { width: 14px; height: 14px; }
.gd-metric[data-tone="teal"] .gd-metric-icon { background: rgb(235 255 247 / 16%); }
.gd-metric-value { display: block; font-size: clamp(21px, 2.2vw, 31px); line-height: 1.05; margin-block: 3px 6px; letter-spacing: -.05em; font-weight: 820; }
.gd-metric-caption, .gd-balance-change { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; color: var(--gd-muted); font-size: 10px; font-weight: 700; }
.gd-delta {
  display: inline-flex; align-items: center; gap: 2px; color: var(--gd-teal); font-weight: 850;
  border-radius: 6px; padding: 2px 5px; background: color-mix(in srgb, var(--gd-teal) 13%, transparent);
}
.gd-delta[data-attention="true"] { color: var(--gd-coral); background: color-mix(in srgb, var(--gd-coral) 13%, transparent); }
.gd-delta svg { width: 11px; height: 11px; stroke-width: 2.4; }
.gd-balance-number { font-size: clamp(28px, 3.6vw, 50px); font-weight: 830; letter-spacing: -.072em; line-height: 1.02; }
.gd-unit { border-radius: 999px; padding: 4px 8px; background: var(--gd-raised); font-size: 10px; font-weight: 820; border: 1px solid var(--gd-line); }
.gd-streams { display: flex; border-radius: 12px; background: var(--gd-inner); padding: 8px 2px; margin-top: 12px; }
.gd-streams div { flex: 1; min-inline-size: 0; padding: 0 8px; }
.gd-streams div + div { border-inline-start: 1px solid var(--gd-line); }
.gd-streams span { display: block; font-size: 9px; color: var(--gd-muted); }
.gd-streams strong { display: block; font-size: 11.5px; font-weight: 820; margin-block-start: 3px; }
.gd-capacity-track, .gd-mix-track { display: block; height: 7px; border-radius: 999px; overflow: hidden; background: var(--gd-track); }
.gd-capacity-track .gd-fill { display: block; block-size: 100%; border-radius: inherit; background: var(--gd-teal); transform-origin: left center; }
.gd-capacity-label { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px; color: var(--gd-muted); font-size: 10px; margin-top: 6px; }
.gd-status {
  --gd-status-color: var(--gd-graph-ink);
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 999px;
  font-size: 10px; font-weight: 800; background: color-mix(in srgb, var(--gd-status-color) 13%, var(--gd-inner));
  color: var(--gd-status-color); white-space: nowrap;
}
.gd-status[data-state="teal"] { --gd-status-color: var(--gd-teal); }
.gd-status[data-state="coral"] { --gd-status-color: var(--gd-coral); }
.gd-status[data-state="ochre"] { --gd-status-color: var(--gd-ochre); }
.gd-status i { inline-size: 5px; block-size: 5px; border-radius: 50%; background: currentColor; }
/* Cute Swipeable 3-DEX Scalp Cards */
.gd-scalp-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 11px; }
.gd-scalp-card {
  display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
  border-radius: 20px; padding: 14px; border: 1px solid var(--gd-rim);
  background: linear-gradient(155deg, var(--gd-raised), var(--gd-inner));
  box-shadow: inset 0 1px 1px var(--gd-edge-light), 0 8px 20px rgb(var(--gd-dark-shadow) / 10%);
  transition: transform .2s ease, box-shadow .2s ease;
}
.gd-scalp-card:hover { transform: translateY(-3px); box-shadow: inset 0 1px 1px var(--gd-edge-light), 0 14px 28px rgb(var(--gd-dark-shadow) / 16%); }
.gd-scalp-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; }
.gd-scalp-coin { display: flex; align-items: center; gap: 8px; }
.gd-coin-badge {
  inline-size: 34px; block-size: 34px; border-radius: 12px; display: grid; place-items: center;
  font-size: 11px; font-weight: 900; background: var(--gd-primary); color: var(--gd-primary-ink);
}
.gd-scalp-coin strong { display: block; font-size: 15px; font-weight: 860; letter-spacing: -.03em; }
.gd-scalp-coin small { display: block; font-size: 10.5px; color: var(--gd-muted); font-weight: 700; }
.gd-wall-meter { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: var(--gd-track); gap: 2px; }
.gd-wall-bid { background: var(--gd-teal); border-radius: 999px 0 0 999px; transition: width .4s ease; }
.gd-wall-ask { background: var(--gd-coral); border-radius: 0 999px 999px 0; transition: width .4s ease; }
.gd-scalp-tags { display: flex; flex-wrap: wrap; gap: 5px; }
.gd-tag { font-size: 10px; font-weight: 780; padding: 3px 8px; border-radius: 999px; background: var(--gd-card); border: 1px solid var(--gd-line); }
.gd-levels { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; background: var(--gd-card); border-radius: 12px; padding: 8px; border: 1px solid var(--gd-line); }
.gd-levels span { display: block; font-size: 9px; color: var(--gd-muted); }
.gd-levels b { display: block; font-size: 11.5px; font-weight: 840; margin-top: 2px; }
/* Open Position Cards */
.gd-pos-row {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
  padding: 11px 13px; border-radius: 15px; border: 1px solid var(--gd-rim); background: var(--gd-inner);
}
.gd-pos-row + .gd-pos-row { margin-top: 8px; }
.gd-pos-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
/* Tables, Charts, Lanes, Dock, Modals */
.gd-table-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.gd-search, .gd-filter {
  display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--gd-line); border-radius: 10px;
  background: var(--gd-inner); min-block-size: 35px; padding: 0 8px;
}
.gd-search svg, .gd-filter svg { width: 13px; height: 13px; color: var(--gd-muted); }
.gd-search input { width: 120px; flex: 1; min-inline-size: 0; border: 0; background: transparent; min-block-size: 33px; font-size: 11px; }
.gd-filter select { border: 0; background: transparent; padding: 5px 0; font-size: 11px; }
.gd-filter select option { color: var(--gd-ink); background: var(--gd-surface); }
.gd-table-scroll { max-inline-size: 100%; overflow: auto; scrollbar-width: thin; }
.gd-table-scroll table { inline-size: 100%; border-spacing: 0; text-align: start; }
.gd-table-scroll th, .gd-table-scroll td { padding: 9px 10px; text-align: start; white-space: nowrap; }
.gd-table-scroll th { background: var(--gd-inner); font-size: 10px; color: var(--gd-muted); font-weight: 800; }
.gd-table-scroll th:first-child { border-radius: 8px 0 0 8px; }
.gd-table-scroll th:last-child { border-radius: 0 8px 8px 0; }
.gd-table-scroll td { font-size: 11.5px; }
.gd-table-scroll tr + tr td { border-top: 1px solid var(--gd-line); }
.gd-empty { padding: 14px 4px; color: var(--gd-muted); font-size: 12px; }
.gd-app [data-tone="ink"] { --gd-series: var(--gd-graph-ink); }
.gd-app [data-tone="coral"] { --gd-series: var(--gd-coral); }
.gd-app [data-tone="teal"] { --gd-series: var(--gd-teal); }
.gd-app [data-tone="ochre"] { --gd-series: var(--gd-ochre); }
.gd-legend { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; color: var(--gd-muted); }
.gd-legend span, .gd-device-list button span:first-child { display: inline-flex; align-items: center; gap: 5px; font-size: 10px; font-weight: 740; }
.gd-legend i, .gd-device-list button span:first-child i { inline-size: 7px; block-size: 7px; border-radius: 50%; background: var(--gd-series); }
.gd-stack-meta { display: flex; justify-content: space-between; align-items: center; height: 20px; gap: 4px; }
.gd-chart-readout { font-size: 10px; font-weight: 830; white-space: nowrap; }
.gd-stack-plot { display: grid; grid-template-columns: repeat(var(--gd-series-count), minmax(0, 1fr)); gap: 4px; block-size: 185px; margin-top: 5px; }
.gd-stack-column { display: flex; flex-direction: column; align-items: center; min-inline-size: 0; border: 0; border-radius: 8px; background: transparent; padding: 3px 0 0; }
.gd-stack-column:is(:focus-visible, :hover, [aria-pressed="true"]) { background: var(--gd-inner); }
.gd-stack-track { display: flex; justify-content: center; align-items: end; flex: 1; inline-size: 100%; border-bottom: 1px solid var(--gd-line); }
.gd-stack-bar { display: flex; flex-direction: column; transform-origin: center bottom; inline-size: min(65%, 38px); min-inline-size: 6px; border-radius: 6px 6px 3px 3px; overflow: hidden; }
.gd-stack-bar i { display: block; flex-basis: 0; background: var(--gd-series); min-block-size: 2px; }
.gd-stack-label { font-size: 9px; color: var(--gd-muted); margin-top: 7px; }
.gd-revenue-main { display: grid; grid-template-columns: 48px minmax(0, 1fr); }
.gd-chart-y { display: flex; flex-direction: column; justify-content: space-between; font-size: 10px; color: var(--gd-muted); }
.gd-line-plot { position: relative; min-inline-size: 0; block-size: 204px; }
.gd-line-plot svg { display: block; width: 100%; height: 100%; overflow: visible; }
.gd-grid-line { stroke: var(--gd-grid); stroke-dasharray: 3 4; vector-effect: non-scaling-stroke; }
.gd-chart-path { fill: none; stroke: var(--gd-series); stroke-width: 2.5; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.gd-line-cursor { stroke: var(--gd-muted); stroke-dasharray: 2 4; vector-effect: non-scaling-stroke; }
.gd-chart-zones { position: absolute; inset: 0; display: flex; }
.gd-chart-zones button { flex: 1; border: 0; background: transparent; padding: 0; }
.gd-line-tooltip {
  pointer-events: none; position: absolute; top: 6px; left: clamp(70px, var(--gd-tooltip-x), calc(100% - 70px)); translate: -50% 0;
  display: grid; gap: 2px; min-inline-size: 138px; padding: 7px 9px; background: var(--gd-surface);
  border: 1px solid var(--gd-line); border-radius: 9px; font-size: 10px; box-shadow: 0 4px 10px rgb(var(--gd-dark-shadow) / 15%);
}
.gd-line-tooltip span { display: flex; justify-content: space-between; gap: 10px; }
.gd-chart-axis { display: flex; justify-content: space-between; margin: 9px 0 0 48px; font-size: 9px; color: var(--gd-muted); }
.gd-device { display: grid; gap: 8px; }
.gd-device-ring { position: relative; inline-size: min(100%, 148px); aspect-ratio: 1; justify-self: center; }
.gd-device-ring svg { display: block; inline-size: 100%; block-size: 100%; }
.gd-device-segment { stroke: var(--gd-series); transition: opacity .2s ease; }
.gd-device-segment[data-muted="true"] { opacity: .29; }
.gd-device-total { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; align-items: center; pointer-events: none; }
.gd-device-total strong { font-size: 21px; font-weight: 850; }
.gd-device-total > span { font-size: 10px; margin-top: 4px; color: var(--gd-muted); }
.gd-device-list { display: grid; gap: 2px; }
.gd-device-list button { display: grid; grid-template-columns: 74px minmax(0, 1fr) 36px; gap: 7px; align-items: center; min-block-size: 32px; text-align: start; background: transparent; border: 0; border-radius: 8px; padding: 3px 6px; }
.gd-device-list button:is(:hover, [aria-pressed="true"]) { background: var(--gd-inner); }
.gd-device-list button strong { text-align: end; font-weight: 850; font-size: 11px; }
.gd-mix-track { height: 4px; }
.gd-mix-track .gd-fill { display: block; block-size: 100%; border-radius: inherit; background: var(--gd-series); }
.gd-lanes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; }
.gd-lane { min-inline-size: 0; border: 1px solid var(--gd-line); background: var(--gd-inner); padding: 9px; border-radius: 16px; display: grid; gap: 7px; align-content: start; }
.gd-lane header { display: flex; align-items: center; gap: 6px; padding-bottom: 4px; }
.gd-lane header i { display: inline-grid; place-items: center; border-radius: 8px; width: 24px; height: 24px; color: var(--gd-series); background: color-mix(in srgb, var(--gd-series) 14%, transparent); }
.gd-lane header svg { width: 13px; height: 13px; }
.gd-lane header h3 { font-size: 11.5px; font-weight: 840; }
.gd-work-item { display: grid; gap: 5px; width: 100%; text-align: start; border-radius: 12px; padding: 10px; border: 1px solid var(--gd-rim); background: var(--gd-card); }
.gd-work-detail { font-size: 10.5px; line-height: 1.45; color: var(--gd-muted); }
.gd-dock { position: absolute; z-index: 3; display: flex; align-items: center; gap: 3px; padding: 4px; border-radius: 999px; }
.gd-dock-side { flex-direction: column; left: -24px; top: clamp(66px, 16vh, 153px); }
.gd-dock-bottom { left: 50%; bottom: -24px; translate: -50% 0; }
.gd-dock a {
  z-index: 1; position: relative; display: flex; gap: 6px; justify-content: center; align-items: center;
  min-inline-size: 44px; min-block-size: 44px; padding: 0 14px; border-radius: 999px;
  font-size: 11px; font-weight: 800; white-space: nowrap;
}
.gd-dock-side a { padding: 0; }
.gd-dock a svg { width: 16px; height: 16px; stroke-width: 1.9; }
.gd-dock a[aria-current="page"] { color: var(--gd-pick-ink); }
.gd-dock a:not([aria-current="page"]):hover { background: var(--gd-inner); }
.gd-dock-indicator {
  position: absolute; inset: 0 auto auto 0; pointer-events: none; visibility: hidden;
  border-radius: 999px; background: var(--gd-pick); box-shadow: inset 0 1px 0 white, 0 2px 7px rgb(var(--gd-dark-shadow) / 16%);
}
.gd-dock-indicator[data-ready="true"] {
  visibility: visible;
  transition: transform .36s cubic-bezier(.24, .89, .26, 1), width .36s cubic-bezier(.24, .89, .26, 1), height .36s cubic-bezier(.24, .89, .26, 1);
}
.gd-dock-side .gd-dock-text, .gd-dock-short { display: none; }
.gd-dock-tip {
  display: none; position: absolute; left: calc(100% + 7px); z-index: 1; pointer-events: none;
  color: var(--gd-ink); background: var(--gd-surface); padding: 6px 9px; border: 1px solid var(--gd-rim);
  border-radius: 7px; box-shadow: 0 3px 8px rgb(var(--gd-dark-shadow) / 17%);
}
.gd-dock-side a:is(:hover, :focus-visible) .gd-dock-tip { display: inline; }
.gd-footer { padding: 33px 3px 1px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.gd-footer > * { border-radius: 999px; padding: 5px 10px; color: var(--gd-ink); font-size: 10px; font-weight: 740; background: var(--gd-raised); display: flex; align-items: center; gap: 6px; }
.gd-dialog {
  max-inline-size: min(calc(100% - 26px), 470px); inline-size: 100%; border-radius: 24px;
  border: 1px solid var(--gd-rim); color: var(--gd-ink); padding: 0; background: var(--gd-surface);
  box-shadow: 0 20px 80px rgb(var(--gd-dark-shadow) / 38%);
}
.gd-dialog::backdrop { background: rgb(30 21 17 / 45%); backdrop-filter: blur(6px); }
.gd-dialog-inner { padding: 18px; }
.gd-dialog-inner > header { display: flex; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.gd-dialog-inner h2 { font-size: 20px; font-weight: 840; letter-spacing: -.04em; }
.gd-quick-list { display: grid; gap: 6px; }
.gd-quick-list button { display: flex; align-items: center; gap: 9px; width: 100%; padding: 9px; text-align: start; border: 1px solid var(--gd-line); border-radius: 10px; background: var(--gd-inner); }
.gd-quick-list button:hover { background: var(--gd-raised); }
.gd-quick-list strong, .gd-quick-list small { display: block; }
.gd-quick-list small { color: var(--gd-muted); margin-top: 2px; font-size: 11px; }
.gd-spin { animation: gd-spin-anim 1s linear infinite; }
@keyframes gd-spin-anim { to { transform: rotate(360deg); } }
@media (max-width: 1060px) {
  .gd-surround { inline-size: calc(100% - 70px); }
  .gd-scalp-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gd-command-grid, .gd-analytics-grid { grid-template-columns: minmax(0, 1fr); }
  .gd-lanes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 760px) {
  .gd-surround { padding-top: 11px; padding-bottom: calc(74px + env(safe-area-inset-bottom)); inline-size: calc(100% - 22px); }
  .gd-top { grid-template-columns: minmax(0, 1fr) auto; padding: 7px 9px; gap: 6px 10px; border-radius: 21px; }
  .gd-ask { grid-area: 2 / 1 / 3 / -1; min-block-size: 40px; }
  .gd-top-actions { grid-area: 1 / 2; }
  .gd-stage { border-radius: 23px; }
  .gd-stage-scroll { block-size: auto; padding: 15px 13px 18px; overflow: visible; }
  .gd-view-head { align-items: flex-start; flex-direction: column; gap: 10px; margin-bottom: 14px; }
  .gd-scalp-grid, .gd-lanes { grid-template-columns: minmax(0, 1fr); }
  .gd-metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gd-dock-side { display: none; }
  .gd-dock-bottom { position: fixed; inset: auto 11px calc(9px + env(safe-area-inset-bottom)); translate: none; justify-content: space-between; }
  .gd-dock-bottom a { flex: 1; flex-direction: column; gap: 2px; padding: 3px 5px; min-block-size: 47px; font-size: 9.5px; }
  .gd-dock-bottom .gd-dock-text { display: none; }
  .gd-dock-bottom .gd-dock-short { display: inline; }
}
`;

const riskPresets = [1, 2, 5, 10] as const;

const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format;
const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format;

type View = "command" | "radar" | "performance" | "earn";

const views = [
  {
    id: "command" as const,
    label: "Scalp Cards",
    short: "Scalp",
    icon: LayoutDashboard,
    description: "Tap a live 3-DEX orderbook wall card — strict 2.0R scalp bracket & BE+ ratchet built in.",
    prompt: "Find the strongest 3-DEX wall scalp now.",
  },
  {
    id: "radar" as const,
    label: "Wall Radar",
    short: "Radar",
    icon: BarChart3,
    description: "Live Binance + Hyperliquid + Lighter bid/ask walls, taker flow, and funding crowding.",
    prompt: "Compare live cross-DEX walls.",
  },
  {
    id: "performance" as const,
    label: "Performance",
    short: "Stats",
    icon: TrendingUp,
    description: "Track your scalp streak, equity curve, cute PnL receipt cards, and CSV trade ledger.",
    prompt: "Show my scalp streak & receipts.",
  },
  {
    id: "earn" as const,
    label: "Earn & Referrals",
    short: "Earn",
    icon: Gift,
    description: "Hyperliquid Builder Code monetization, referral rebates, and Anti-Tilt Shield controls.",
    prompt: "Calculate Builder Code & referral USDC.",
  },
];

gsap.registerPlugin(useGSAP);

function Badge({ status, tone }: { status: string; tone?: "teal" | "coral" | "ochre" | "ink" }) {
  const s = status.toLowerCase();
  const state =
    tone ??
    (s.includes("long") || s.includes("win") || s.includes("live") || s.includes("approved") || s.includes("be+")
      ? "teal"
      : s.includes("short") || s.includes("loss") || s.includes("tilt") || s.includes("ask")
        ? "coral"
        : s.includes("paper") || s.includes("streak")
          ? "ochre"
          : "ink");
  return (
    <span className="gd-status" data-state={state}>
      <i aria-hidden="true" />
      {status}
    </span>
  );
}

function Panel({
  title,
  subtitle,
  action,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`gd-panel ${className}`} data-gd-enter>
      <header className="gd-panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Metric({
  title,
  icon,
  valueText,
  change,
  detail,
  tone,
}: {
  title: string;
  icon: ReactNode;
  valueText: string;
  change?: string;
  detail?: string;
  tone?: "teal" | "coral";
}) {
  const isNeg = change?.startsWith("-");
  return (
    <article className="gd-metric" data-tone={tone} data-gd-enter>
      <div className="gd-metric-head">
        <span>{title}</span>
        <span className="gd-metric-icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <strong className="gd-metric-value">{valueText}</strong>
      <div className="gd-metric-caption">
        {change && (
          <span className="gd-delta" data-attention={tone === "coral" || isNeg}>
            {isNeg ? <ArrowDownRight aria-hidden="true" /> : <ArrowUpRight aria-hidden="true" />}
            {change}
          </span>
        )}
        <span>{detail ?? "live"}</span>
      </div>
    </article>
  );
}

type Point = [number, number];
function curve(points: Point[]) {
  return points.reduce((path, [x, y], index) => {
    if (index === 0) return `M ${x} ${y}`;
    const [px, py] = points[index - 1];
    const mid = (x + px) / 2;
    return `${path} C ${mid} ${py}, ${mid} ${y}, ${x} ${y}`;
  }, "");
}

function EquityChart({ history }: { history: Array<{ t: number; equity: number }> }) {
  const fillId = `eq-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [active, setActive] = useState<number | null>(null);
  const ptsRaw = history.length >= 2 ? history.slice(-12) : [{ t: Date.now() - 60_000, equity: 1000 }, { t: Date.now(), equity: 1000 }];
  const vals = ptsRaw.map((p) => p.equity);
  const low = Math.min(...vals) - Math.max(2, (Math.max(...vals) - Math.min(...vals)) * 0.25);
  const high = Math.max(...vals) + Math.max(2, (Math.max(...vals) - Math.min(...vals)) * 0.25);
  const span = Math.max(1, high - low);
  const w = 600;
  const h = 200;
  const pts: Point[] = vals.map((v, i) => [(i * w) / Math.max(1, vals.length - 1), h - ((v - low) / span) * h]);
  const line = curve(pts);
  const ticks = [high, low + span * 0.75, low + span * 0.5, low + span * 0.25, low];

  return (
    <figure aria-label="Scalp equity curve">
      <div className="gd-revenue-main">
        <div className="gd-chart-y" aria-hidden="true">
          {ticks.map((v, i) => (
            <span key={i}>{usd0(v)}</span>
          ))}
        </div>
        <div className="gd-line-plot" onMouseLeave={() => setActive(null)}>
          <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
            <defs>
              <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--gd-teal)" stopOpacity=".32" />
                <stop offset="1" stopColor="var(--gd-teal)" stopOpacity=".02" />
              </linearGradient>
            </defs>
            {ticks.map((_, i) => (
              <line key={i} className="gd-grid-line" x1="0" x2={w} y1={(h * i) / 4} y2={(h * i) / 4} />
            ))}
            <g className="gd-line-reveal">
              <path d={`${line} L ${w} ${h} H 0 Z`} fill={`url(#${fillId})`} />
              <path className="gd-chart-path" data-tone="teal" d={line} />
            </g>
            {active !== null && pts[active] && (
              <g>
                <line className="gd-line-cursor" x1={pts[active][0]} x2={pts[active][0]} y1="0" y2={h} />
                <circle cx={pts[active][0]} cy={pts[active][1]} r="4.5" fill="var(--gd-teal)" />
              </g>
            )}
          </svg>
          <div className="gd-chart-zones">
            {ptsRaw.map((p, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Point ${idx + 1}: ${usd2(p.equity)}`}
                onMouseEnter={() => setActive(idx)}
                onClick={() => setActive(idx)}
              />
            ))}
          </div>
          {active !== null && ptsRaw[active] && (
            <div
              className="gd-line-tooltip"
              style={{ "--gd-tooltip-x": `${(active / Math.max(1, ptsRaw.length - 1)) * 100}%` } as CSSProperties}
            >
              <strong>{new Date(ptsRaw[active].t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong>
              <span>
                Equity <b>{usd2(ptsRaw[active].equity)}</b>
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="gd-chart-axis">
        {ptsRaw.filter((_, i) => i === 0 || i === ptsRaw.length - 1 || i === Math.floor(ptsRaw.length / 2)).map((p, i) => (
          <span key={i}>{new Date(p.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        ))}
      </div>
    </figure>
  );
}

function Dock({ active, side = false, select }: { active: View; side?: boolean; select: (view: View) => void }) {
  const nav = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const container = nav.current;
    const indicator = marker.current;
    if (!container || !indicator) return;
    const adjust = () => {
      const current = container.querySelector<HTMLElement>('[aria-current="page"]');
      if (!current) return;
      indicator.style.width = `${current.offsetWidth}px`;
      indicator.style.height = `${current.offsetHeight}px`;
      indicator.style.transform = `translate(${current.offsetLeft}px, ${current.offsetTop}px)`;
      indicator.dataset.ready = "true";
    };
    const observer = new ResizeObserver(adjust);
    observer.observe(container);
    container.querySelectorAll("a").forEach((link) => observer.observe(link));
    adjust();
    return () => observer.disconnect();
  }, [active]);

  const onSelect = (event: MouseEvent<HTMLAnchorElement>, id: View) => {
    event.preventDefault();
    select(id);
  };

  return (
    <nav
      ref={nav}
      className={side ? "gd-dock gd-dock-side" : "gd-dock gd-dock-bottom"}
      aria-label={side ? "Workspace shortcuts" : "Workspace views"}
    >
      <span ref={marker} className="gd-dock-indicator" aria-hidden="true" />
      {views.map(({ id, label, short, icon: Icon }) => (
        <a
          href={`#${id}`}
          key={id}
          aria-label={label}
          aria-current={active === id ? "page" : undefined}
          onClick={(e) => onSelect(e, id)}
        >
          <Icon aria-hidden="true" />
          <span className="gd-dock-text" aria-hidden="true">{label}</span>
          <span className="gd-dock-short" aria-hidden="true">{short}</span>
          {side && <span className="gd-dock-tip" aria-hidden="true">{label}</span>}
        </a>
      ))}
    </nav>
  );
}

function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className="gd-dialog"
      ref={ref}
      aria-labelledby={label}
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <section className="gd-dialog-inner">
        <header>
          <h2 id={label}>{title}</h2>
          <button type="button" className="gd-icon-button" aria-label="Close" onClick={() => ref.current?.close()}>
            <X aria-hidden="true" />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}

function saveCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((row) => row.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function GlassyDashboard({
  backgroundImage = studioPhoto,
  backgroundCredit = { label: "Spatial Glass · SnapPerp", href: "https://unsplash.com" },
  workspaceName = "SNAPPERP",
  panelFrost = 14,
  initialTheme = "light",
  mode,
  onModeChange,
  markets,
  mids,
  updatedAt,
  refreshing,
  onRefresh,
  riskUsd,
  onRiskChange,
  paper,
  onResetPaper,
  hlAccount,
  walletBusy,
  onConnectWallet,
  onApproveBuilder,
  onBindReferrer,
  onSnapScalp,
  onClosePaper,
  onLockPaperBe,
  onCloseLive,
  onLockLiveBe,
  latestReceipt,
  onDismissReceipt,
  statusBanner,
  onClearBanner,
  incomingRef,
}: GlassyDashboardProps) {
  const [view, setView] = useState<View>("command");
  const [theme, setTheme] = useState(initialTheme);
  const [bgSrc, setBgSrc] = useState(backgroundImage);
  const [modal, setModal] = useState<"search" | "alerts" | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<ClosedScalpRecord | null>(null);
  const [snappingCoin, setSnappingCoin] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [refInput, setRefInput] = useState(incomingRef || DEFAULT_REFERRAL_CODE);
  const [calcUsers, setCalcUsers] = useState(500);
  const [calcVolPerUser, setCalcVolPerUser] = useState(5000);
  const [searchQuery, setSearchQuery] = useState("");
  const [radarFilter, setRadarFilter] = useState<"ALL" | "LONG" | "SHORT">("ALL");

  const root = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (latestReceipt) setReceiptPreview(latestReceipt);
  }, [latestReceipt]);

  useGSAP(
    () => {
      if (!content.current) return;
      gsap.fromTo(
        content.current.querySelectorAll("[data-gd-enter]"),
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, stagger: 0.04, duration: 0.42, ease: "power3.out", clearProps: "transform,opacity" }
      );
    },
    { scope: content, dependencies: [view] }
  );

  const level = getLevelInfo(paper.xp);
  const paperUpnl = paper.openPositions.reduce((sum, p) => {
    const px = mids[p.symbol] || p.entryPx;
    return sum + (p.side === "LONG" ? px - p.entryPx : p.entryPx - px) * p.size;
  }, 0);
  const paperEquity = paper.cashUsd + paperUpnl;
  const totalTrades = paper.closedTrades.length;
  const wins = paper.closedTrades.filter((t) => t.pnlUsd > 0).length;
  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;

  const displayEquity = mode === "LIVE" && hlAccount ? hlAccount.accountValue : paperEquity;
  const displayFree = mode === "LIVE" && hlAccount ? hlAccount.withdrawable : paper.cashUsd;
  const displayUpnl = mode === "LIVE" && hlAccount ? hlAccount.totalUpnl : paperUpnl;

  const appOrigin =
    typeof window !== "undefined" ? window.location.origin : String(import.meta.env.VITE_APP_URL || "https://snapperp.xyz");
  const myRefCode = hlAccount ? hlAccount.address.slice(2, 8).toUpperCase() : DEFAULT_REFERRAL_CODE;
  const myRefUrl = `${appOrigin}/?ref=${myRefCode}`;

  const dailyVol = calcUsers * calcVolPerUser;
  const dailyBuilderUsd = (dailyVol * BUILDER_FEE_BPS) / 10_000;
  const monthlyBuilderUsd = dailyBuilderUsd * 30;

  const currentView = views.find((v) => v.id === view)!;
  const plans = markets.map((m) => buildScalpPlan(m, riskUsd));

  const handleSnap = async (plan: ComputedScalpPlan) => {
    setSnappingCoin(plan.market.symbol);
    try {
      await onSnapScalp(plan);
    } finally {
      setSnappingCoin(null);
    }
  };

  const copyReferral = () => {
    navigator.clipboard?.writeText(myRefUrl);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 1800);
  };

  const exportCsv = () => {
    saveCsv("snapperp-scalp-ledger.csv", [
      ["ID", "Mode", "Symbol", "Side", "Entry", "Exit", "Size", "PnL USD", "R-Multiple", "Vibe", "Reason", "Closed"],
      ...paper.closedTrades.map((t) => [
        t.id,
        t.mode,
        t.symbol,
        t.side,
        t.entryPx,
        t.exitPx,
        t.size,
        t.pnlUsd,
        t.rMultiple,
        t.vibeTag,
        t.reason,
        new Date(t.closedAt).toISOString(),
      ]),
    ]);
  };

  const receiptImgUrl = receiptPreview ? renderReceiptDataUrl(receiptPreview, myRefUrl) : "";

  return (
    <div
      className="gd-app"
      data-theme={theme}
      ref={root}
      style={{ "--gd-panel-frost": `${panelFrost}px` } as CSSProperties}
    >
      <style>{dashboardStyles}</style>
      <img
        className="gd-background"
        src={bgSrc}
        onError={() => {
          if (bgSrc !== fallbackUnsplash) setBgSrc(fallbackUnsplash);
        }}
        alt=""
        aria-hidden="true"
      />

      <div className="gd-surround">
        <header className="gd-top">
          <div className="gd-brand">
            <span className="gd-logo" aria-hidden="true">
              <Zap />
            </span>
            <div>
              <strong>{workspaceName}</strong>
              <small>Duolingo for Perp Scalping · 3-DEX Walls</small>
            </div>
          </div>

          <button type="button" className="gd-ask" onClick={() => setModal("search")}>
            <span className="gd-orb" aria-hidden="true" />
            <span className="gd-prompt">{currentView.prompt}</span>
            <Search aria-hidden="true" className="gd-ask-search" />
          </button>

          <div className="gd-top-actions">
            <div className="gd-period" role="group" aria-label="Trading mode">
              <button type="button" aria-pressed={mode === "PAPER"} onClick={() => onModeChange("PAPER")}>
                Paper $1k
              </button>
              <button type="button" aria-pressed={mode === "LIVE"} onClick={() => onModeChange("LIVE")}>
                Live HL
              </button>
            </div>
            <button
              type="button"
              className={hlAccount ? "gd-secondary" : "gd-primary"}
              style={{ minBlockSize: 38, padding: "0 12px" }}
              onClick={onConnectWallet}
              disabled={walletBusy}
            >
              <Wallet aria-hidden="true" />
              {hlAccount ? `${hlAccount.address.slice(0, 6)}...${hlAccount.address.slice(-4)}` : "Connect"}
            </button>
            <button type="button" className="gd-icon-button" title="Refresh 3-DEX books" onClick={onRefresh}>
              <RefreshCw className={refreshing ? "gd-spin" : ""} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="gd-icon-button"
              title="Toggle theme"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
            </button>
            <button type="button" className="gd-icon-button gd-notices" title="Top wall alerts" onClick={() => setModal("alerts")}>
              <Bell aria-hidden="true" />
              {markets.length > 0 && <i aria-hidden="true" />}
            </button>
          </div>
        </header>

        <div className="gd-stage-wrap">
          <Dock active={view} side select={setView} />
          <main className="gd-stage">
            <div className="gd-stage-scroll">
              <header className="gd-view-head">
                <div>
                  <h1>{currentView.label}</h1>
                  <p>{currentView.description}</p>
                </div>
                <div className="gd-view-actions">
                  {view === "command" && (
                    <div className="gd-period" role="group" aria-label="Max scalp risk per trade">
                      {riskPresets.map((r) => (
                        <button key={r} type="button" aria-pressed={riskUsd === r} onClick={() => onRiskChange(r)}>
                          ${r} Risk
                        </button>
                      ))}
                    </div>
                  )}
                  {view === "performance" && (
                    <button type="button" className="gd-primary" onClick={exportCsv}>
                      <ArrowDownToLine aria-hidden="true" /> Export CSV
                    </button>
                  )}
                  {mode === "PAPER" && view === "command" && (
                    <button type="button" className="gd-secondary" onClick={onResetPaper} title="Reset $1,000 paper bankroll">
                      <RotateCcw aria-hidden="true" /> Reset $1k
                    </button>
                  )}
                </div>
              </header>

              {statusBanner && (
                <div
                  style={{
                    marginBottom: 12,
                    padding: "10px 14px",
                    borderRadius: 14,
                    background: "var(--gd-raised)",
                    border: `1px solid ${statusBanner.tone === "teal" ? "var(--gd-teal)" : "var(--gd-coral)"}`,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 12,
                    fontWeight: 760,
                  }}
                >
                  <span>{statusBanner.text}</span>
                  <button type="button" className="gd-secondary" style={{ minBlockSize: 28, padding: "2px 10px" }} onClick={onClearBanner}>
                    OK
                  </button>
                </div>
              )}

              <div className="gd-content" ref={content} key={view}>
                {view === "command" && (
                  <div style={{ display: "grid", gap: 14 }}>
                    <div className="gd-command-grid">
                      <Panel
                        title={mode === "LIVE" ? "Hyperliquid Real Equity" : "Instant Paper Bankroll"}
                        subtitle={
                          mode === "LIVE"
                            ? hlAccount
                              ? `Non-custodial L1 · Builder Fee ${BUILDER_FEE_BPS} bps ${hlAccount.builderApproved ? "(Active)" : "(Approve in Earn)"}`
                              : "Connect wallet to snap real USDC brackets on Hyperliquid"
                            : "Live real-time Hyperliquid prices · auto-SL, auto-TP & BE+ ratchet"
                        }
                        action={<Badge status={mode === "LIVE" ? "LIVE HYPERLIQUID" : "FREE PAPER MODE"} />}
                      >
                        <div className="gd-balance-number">{usd2(displayEquity)}</div>
                        <div className="gd-balance-change">
                          <span className="gd-delta" data-attention={displayUpnl < 0}>
                            {displayUpnl < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
                            {displayUpnl >= 0 ? `+${usd2(displayUpnl)}` : usd2(displayUpnl)} live uPnL
                          </span>
                          <span>· True-Scalp SL capped at ${riskUsd} (2.0R target)</span>
                        </div>
                        <div className="gd-streams">
                          <div>
                            <span>Available</span>
                            <strong>{usd2(displayFree)}</strong>
                          </div>
                          <div>
                            <span>Scalp Level</span>
                            <strong>Lv.{level.level} · {level.tier}</strong>
                          </div>
                          <div>
                            <span>Win Rate</span>
                            <strong>{totalTrades ? `${winRate.toFixed(0)}% (${wins}/${totalTrades})` : "Ready"}</strong>
                          </div>
                        </div>
                      </Panel>

                      <div className="gd-summary">
                        <Metric
                          title="Scalp Streak"
                          icon={<Flame />}
                          valueText={`${paper.streak} 🔥`}
                          change={`Best ${paper.bestStreak}`}
                          detail="Duolingo combo"
                          tone="teal"
                        />
                        <Metric
                          title="Total XP"
                          icon={<Trophy />}
                          valueText={`${paper.xp} XP`}
                          change={`${level.progressPct}%`}
                          detail={`to ${level.nextXp} XP`}
                        />
                        <Metric
                          title="Anti-Tilt Shield"
                          icon={<ShieldCheck />}
                          valueText={paper.antiTiltActive ? "ACTIVE" : "ARMED"}
                          change={`$${riskUsd} cap`}
                          detail="never inverse R:R"
                          tone={paper.antiTiltActive ? "coral" : undefined}
                        />
                        <Metric
                          title="Open Scalps"
                          icon={<Zap />}
                          valueText={String(mode === "LIVE" ? hlAccount?.positions.length || 0 : paper.openPositions.length)}
                          change={mode === "LIVE" ? "L1 OCO" : "Auto BE+"}
                          detail="live mark tick"
                        />
                      </div>
                    </div>

                    <Panel
                      title="Live 3-DEX Scalp Cards"
                      subtitle={`Ranked by live Binance + Hyperliquid + Lighter bid/ask wall strength · strict $${riskUsd} max risk -> ~$${(riskUsd * 2.05).toFixed(2)} target (2.05R)`}
                      action={<Badge status={`${markets.length} Markets Live`} tone="teal" />}
                    >
                      {!plans.length ? (
                        <p className="gd-empty">Loading live Binance, Hyperliquid, and Lighter orderbooks...</p>
                      ) : (
                        <div className="gd-scalp-grid">
                          {plans.slice(0, 6).map((plan) => {
                            const m = plan.market;
                            const isLong = m.side === "LONG";
                            const bidBar = Math.max(12, Math.min(88, Math.round(50 + m.compositeWallPct / 2)));
                            const busy = snappingCoin === m.symbol;
                            return (
                              <article className="gd-scalp-card" key={m.symbol}>
                                <div className="gd-scalp-head">
                                  <div className="gd-scalp-coin">
                                    <span className="gd-coin-badge">{m.symbol}</span>
                                    <div>
                                      <strong>${m.livePx.toLocaleString(undefined, { maximumFractionDigits: m.pxDecimals })}</strong>
                                      <small>
                                        24h {m.chg24hPct >= 0 ? "+" : ""}{m.chg24hPct}% · {m.confidence}% conf
                                      </small>
                                    </div>
                                  </div>
                                  <Badge status={`${m.side} · ${plan.rr}R`} />
                                </div>

                                <div className="gd-scalp-tags">
                                  <span className="gd-tag">{m.vibeTag}</span>
                                  <span className="gd-tag">TB5 {m.takerBuy5mPct.toFixed(0)}%</span>
                                  <span className="gd-tag">{plan.leverage}x · ${plan.notionalUsd}</span>
                                </div>

                                <div>
                                  <div className="gd-wall-meter" aria-label={`Bid ${bidBar}% vs Ask ${100 - bidBar}%`}>
                                    <span className="gd-wall-bid" style={{ width: `${bidBar}%` }} />
                                    <span className="gd-wall-ask" style={{ width: `${100 - bidBar}%` }} />
                                  </div>
                                  <div className="gd-capacity-label">
                                    <span>BN {m.bnImbPct >= 0 ? "+" : ""}{m.bnImbPct.toFixed(0)}%</span>
                                    <span>HL {m.hlImbPct >= 0 ? "+" : ""}{m.hlImbPct.toFixed(0)}%</span>
                                    <span>LT {m.ltImbPct >= 0 ? "+" : ""}{m.ltImbPct.toFixed(0)}%</span>
                                  </div>
                                </div>

                                <div className="gd-levels">
                                  <div>
                                    <span>Entry</span>
                                    <b>${plan.entryPx}</b>
                                  </div>
                                  <div>
                                    <span>SL (-${plan.riskUsd.toFixed(2)})</span>
                                    <b>${plan.slPx}</b>
                                  </div>
                                  <div>
                                    <span>TP (+${plan.rewardUsd.toFixed(2)})</span>
                                    <b>${plan.tpPx}</b>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  className={isLong ? "gd-teal-btn" : "gd-coral-btn"}
                                  disabled={busy}
                                  onClick={() => handleSnap(plan)}
                                >
                                  <Sparkles aria-hidden="true" />
                                  {busy
                                    ? "Executing..."
                                    : mode === "LIVE"
                                      ? `Snap Live ${m.side} ${m.symbol}`
                                      : `Snap ${m.side} ${m.symbol} ($${riskUsd})`}
                                </button>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </Panel>

                    <Panel
                      title={mode === "LIVE" ? "Open Hyperliquid L1 Positions" : "Active Paper Scalps (Auto-Ratchet Live)"}
                      subtitle="Live mark-to-market uPnL · 1-tap BE+ stop lock · close to mint shareable PnL receipt"
                    >
                      {mode === "PAPER" ? (
                        paper.openPositions.length === 0 ? (
                          <p className="gd-empty">No open paper scalps yet — tap any cute card above to snap your first 2.0R scalp!</p>
                        ) : (
                          paper.openPositions.map((pos) => {
                            const px = mids[pos.symbol] || pos.entryPx;
                            const uPnl = (pos.side === "LONG" ? px - pos.entryPx : pos.entryPx - px) * pos.size;
                            return (
                              <div className="gd-pos-row" key={pos.id}>
                                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                                  <Badge status={`${pos.side} ${pos.symbol}`} />
                                  <strong>{pos.size} {pos.symbol} @ ${pos.entryPx}</strong>
                                  <span style={{ color: "var(--gd-muted)", fontSize: 11 }}>
                                    Mark ${px.toPrecision(5)} · SL ${pos.slPx} · TP ${pos.tpPx}
                                  </span>
                                  {pos.beLocked && <Badge status="BE+ Locked" tone="teal" />}
                                </div>
                                <div className="gd-pos-actions">
                                  <strong style={{ color: uPnl >= 0 ? "var(--gd-teal)" : "var(--gd-coral)", fontSize: 14 }}>
                                    {uPnl >= 0 ? `+${usd2(uPnl)}` : usd2(uPnl)}
                                  </strong>
                                  {!pos.beLocked && uPnl > 0 && (
                                    <button type="button" className="gd-secondary" onClick={() => onLockPaperBe(pos.id)}>
                                      <Lock aria-hidden="true" /> Lock BE+
                                    </button>
                                  )}
                                  <button type="button" className="gd-primary" onClick={() => onClosePaper(pos)}>
                                    Close & Receipt
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )
                      ) : !hlAccount || hlAccount.positions.length === 0 ? (
                        <p className="gd-empty">
                          {hlAccount
                            ? "No open Hyperliquid positions right now. Tap any live card above to submit an atomic L1 bracket!"
                            : "Connect your wallet in the top bar to view & trade real Hyperliquid positions."}
                        </p>
                      ) : (
                        hlAccount.positions.map((pos) => (
                          <div className="gd-pos-row" key={pos.coin}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                              <Badge status={`${pos.side} ${pos.coin}`} />
                              <strong>{pos.size} {pos.coin} @ ${pos.entryPx} ({pos.leverage}x)</strong>
                              <span style={{ color: "var(--gd-muted)", fontSize: 11 }}>Mark ${pos.markPx}</span>
                            </div>
                            <div className="gd-pos-actions">
                              <strong style={{ color: pos.uPnL >= 0 ? "var(--gd-teal)" : "var(--gd-coral)", fontSize: 14 }}>
                                {pos.uPnL >= 0 ? `+${usd2(pos.uPnL)}` : usd2(pos.uPnL)}
                              </strong>
                              {pos.uPnL > 0 && (
                                <button type="button" className="gd-secondary" onClick={() => onLockLiveBe(pos)}>
                                  <Lock aria-hidden="true" /> L1 BE+
                                </button>
                              )}
                              <button type="button" className="gd-primary" onClick={() => onCloseLive(pos)}>
                                Close L1
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </Panel>
                  </div>
                )}

                {view === "radar" && (
                  <div className="gd-analytics">
                    <Panel
                      title="Full Cross-DEX Wall Matrix"
                      subtitle="Real-time orderbook imbalance across Binance Futures, Hyperliquid L2, and Lighter L2"
                      action={
                        <div className="gd-table-tools">
                          <label className="gd-filter">
                            <Filter aria-hidden="true" />
                            <select value={radarFilter} onChange={(e) => setRadarFilter(e.target.value as any)}>
                              <option value="ALL">All Sides</option>
                              <option value="LONG">Long Walls</option>
                              <option value="SHORT">Short Walls</option>
                            </select>
                          </label>
                        </div>
                      }
                    >
                      <div className="gd-table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Market</th>
                              <th>Price (24h)</th>
                              <th>Signal</th>
                              <th>Binance ±0.5%</th>
                              <th>Hyperliquid</th>
                              <th>Lighter</th>
                              <th>Key Bid Wall</th>
                              <th>Key Ask Wall</th>
                              <th>5m Buy%</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {plans
                              .filter((p) => radarFilter === "ALL" || p.market.side === radarFilter)
                              .map((p) => {
                                const m = p.market;
                                return (
                                  <tr key={m.symbol}>
                                    <td><strong>{m.symbol}</strong></td>
                                    <td>${m.livePx} ({m.chg24hPct >= 0 ? "+" : ""}{m.chg24hPct}%)</td>
                                    <td><Badge status={`${m.side} · ${m.vibeTag}`} /></td>
                                    <td style={{ color: m.bnImbPct >= 0 ? "var(--gd-teal)" : "var(--gd-coral)", fontWeight: 800 }}>
                                      {m.bnImbPct >= 0 ? "+" : ""}{m.bnImbPct}%
                                    </td>
                                    <td style={{ color: m.hlImbPct >= 0 ? "var(--gd-teal)" : "var(--gd-coral)", fontWeight: 800 }}>
                                      {m.hlImbPct >= 0 ? "+" : ""}{m.hlImbPct}%
                                    </td>
                                    <td style={{ color: m.ltImbPct >= 0 ? "var(--gd-teal)" : "var(--gd-coral)", fontWeight: 800 }}>
                                      {m.ltImbPct >= 0 ? "+" : ""}{m.ltImbPct}%
                                    </td>
                                    <td>{m.keyBidWall}</td>
                                    <td>{m.keyAskWall}</td>
                                    <td>{m.takerBuy5mPct.toFixed(0)}%</td>
                                    <td>
                                      <button
                                        type="button"
                                        className="gd-secondary"
                                        style={{ minBlockSize: 30, padding: "4px 10px" }}
                                        onClick={() => handleSnap(p)}
                                      >
                                        Snap ${riskUsd}
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    </Panel>
                  </div>
                )}

                {view === "performance" && (
                  <div className="gd-analytics">
                    <div className="gd-metric-grid">
                      <Metric title="Paper Equity" icon={<CircleDollarSign />} valueText={usd2(paperEquity)} change={usd2(paperEquity - 1000)} tone="teal" />
                      <Metric title="Win Rate" icon={<Trophy />} valueText={`${winRate.toFixed(1)}%`} change={`${wins}W / ${totalTrades - wins}L`} />
                      <Metric title="Best Streak" icon={<Flame />} valueText={`${paper.bestStreak} 🔥`} detail={`Current ${paper.streak}`} />
                      <Metric title="XP & Tier" icon={<Sparkles />} valueText={`${paper.xp} XP`} detail={level.tier} />
                    </div>

                    <Panel title="Scalp Equity Progression" subtitle="Live mark-to-market trajectory from every snapped card">
                      <EquityChart history={paper.equityHistory} />
                    </Panel>

                    <Panel
                      title="Closed Scalp Ledger & Shareable Receipts"
                      subtitle="Click Receipt on any scalp to download a cute spatial PnL card or post to X"
                      action={
                        <label className="gd-search">
                          <Search aria-hidden="true" />
                          <input
                            type="search"
                            placeholder="Filter symbol..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                          />
                        </label>
                      }
                    >
                      <div className="gd-table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Market</th>
                              <th>Mode</th>
                              <th>Entry → Exit</th>
                              <th>PnL (R)</th>
                              <th>Wall Signal</th>
                              <th>Reason</th>
                              <th>Flex</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paper.closedTrades
                              .filter((t) => t.symbol.toLowerCase().includes(searchQuery.trim().toLowerCase()))
                              .map((t) => (
                                <tr key={t.id}>
                                  <td><strong>{t.side} {t.symbol}</strong></td>
                                  <td><Badge status={t.mode} /></td>
                                  <td>${t.entryPx} → ${t.exitPx}</td>
                                  <td style={{ color: t.pnlUsd >= 0 ? "var(--gd-teal)" : "var(--gd-coral)", fontWeight: 820 }}>
                                    {t.pnlUsd >= 0 ? "+" : ""}{usd2(t.pnlUsd)} ({t.rMultiple >= 0 ? "+" : ""}{t.rMultiple}R)
                                  </td>
                                  <td>{t.vibeTag}</td>
                                  <td>{t.reason}</td>
                                  <td>
                                    <button
                                      type="button"
                                      className="gd-secondary"
                                      style={{ minBlockSize: 28, padding: "2px 9px" }}
                                      onClick={() => setReceiptPreview(t)}
                                    >
                                      <Share2 aria-hidden="true" /> Receipt
                                    </button>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                      {paper.closedTrades.length === 0 && (
                        <p className="gd-empty">No closed scalps yet — close an open paper scalp to generate your first cute PnL receipt!</p>
                      )}
                    </Panel>
                  </div>
                )}

                {view === "earn" && (
                  <div className="gd-analytics">
                    <div className="gd-command-grid">
                      <Panel
                        title="Hyperliquid Builder Code & Referral Hub"
                        subtitle="Earn non-custodial on-chain USDC per scalp via Hyperliquid Builder Codes + 10% protocol referral rebates"
                        action={<Badge status={hlAccount?.builderApproved ? "Builder Approved" : `${BUILDER_FEE_BPS} bps Fee`} />}
                      >
                        <div style={{ display: "grid", gap: 10 }}>
                          <div className="gd-work-item">
                            <strong style={{ fontSize: 12 }}>Your Viral Referral Link</strong>
                            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                              <code style={{ fontSize: 11.5, background: "var(--gd-inner)", padding: "6px 10px", borderRadius: 8, flex: 1 }}>
                                {myRefUrl}
                              </code>
                              <button type="button" className="gd-primary" onClick={copyReferral}>
                                {copiedRef ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                                {copiedRef ? "Copied!" : "Copy Link"}
                              </button>
                            </div>
                          </div>

                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                            <button type="button" className="gd-teal-btn" onClick={onApproveBuilder} disabled={!hlAccount || walletBusy}>
                              <ShieldCheck aria-hidden="true" />
                              {hlAccount?.builderApproved ? "Builder Fee Active" : `Approve ${BUILDER_FEE_BPS} bps Builder`}
                            </button>
                            <a href={LIGHTER_REF_URL} target="_blank" rel="noreferrer" className="gd-secondary">
                              Lighter 0% Fee DEX <ExternalLink aria-hidden="true" />
                            </a>
                          </div>

                          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                            <label className="gd-search" style={{ flex: 1 }}>
                              <Gift aria-hidden="true" />
                              <input
                                type="text"
                                value={refInput}
                                onChange={(e) => setRefInput(e.target.value)}
                                placeholder="Hyperliquid referral code"
                              />
                            </label>
                            <button
                              type="button"
                              className="gd-primary"
                              disabled={!hlAccount || walletBusy}
                              onClick={() => onBindReferrer(refInput)}
                            >
                              Bind HL Referrer
                            </button>
                          </div>
                          <small style={{ color: "var(--gd-muted)", fontSize: 10.5 }}>
                            Builder Treasury: <code>{BUILDER_ADDRESS}</code>
                          </small>
                        </div>
                      </Panel>

                      <Panel
                        title="Protocol Revenue Calculator"
                        subtitle="Estimate daily & monthly non-custodial Builder Code USDC revenue"
                      >
                        <div style={{ display: "grid", gap: 12 }}>
                          <div>
                            <div className="gd-capacity-label">
                              <span>Active Daily Scalpers</span>
                              <strong>{calcUsers.toLocaleString()} users</strong>
                            </div>
                            <input
                              type="range"
                              min={50}
                              max={5000}
                              step={50}
                              value={calcUsers}
                              onChange={(e) => setCalcUsers(Number(e.target.value))}
                              style={{ width: "100%", marginTop: 6 }}
                            />
                          </div>
                          <div>
                            <div className="gd-capacity-label">
                              <span>Avg Daily Volume / Scalper</span>
                              <strong>{usd0(calcVolPerUser)} / day</strong>
                            </div>
                            <input
                              type="range"
                              min={1000}
                              max={25000}
                              step={1000}
                              value={calcVolPerUser}
                              onChange={(e) => setCalcVolPerUser(Number(e.target.value))}
                              style={{ width: "100%", marginTop: 6 }}
                            />
                          </div>
                          <div className="gd-streams">
                            <div>
                              <span>Daily Volume</span>
                              <strong>${(dailyVol / 1e6).toFixed(2)}M</strong>
                            </div>
                            <div>
                              <span>Daily USDC ({BUILDER_FEE_BPS} bps)</span>
                              <strong style={{ color: "var(--gd-teal)" }}>{usd0(dailyBuilderUsd)}</strong>
                            </div>
                            <div>
                              <span>Monthly USDC</span>
                              <strong style={{ color: "var(--gd-teal)" }}>{usd0(monthlyBuilderUsd)}</strong>
                            </div>
                          </div>
                        </div>
                      </Panel>
                    </div>

                    <div className="gd-lanes">
                      <section className="gd-lane">
                        <header>
                          <i data-tone="teal"><Zap /></i>
                          <h3>1. Zero-Custody L1</h3>
                        </header>
                        <div className="gd-work-item">
                          <strong>User Signs Direct</strong>
                          <span className="gd-work-detail">Users keep 100% custody in MetaMask/Rabby. Orders execute atomically on Hyperliquid L1 with native SL/TP brackets.</span>
                        </div>
                      </section>
                      <section className="gd-lane">
                        <header>
                          <i data-tone="coral"><Flame /></i>
                          <h3>2. Viral Receipt Loop</h3>
                        </header>
                        <div className="gd-work-item">
                          <strong>1-Tap X Flex Cards</strong>
                          <span className="gd-work-detail">Every green scalp mints a frosted-glass PNG receipt with the trader's referral link baked in.</span>
                        </div>
                      </section>
                      <section className="gd-lane">
                        <header>
                          <i data-tone="ochre"><ShieldCheck /></i>
                          <h3>3. Anti-Tilt Shield</h3>
                        </header>
                        <div className="gd-work-item">
                          <strong>Fixed 2.0R Geometry</strong>
                          <span className="gd-work-detail">Auto-sizes every scalp to strict $1–$10 max SL and auto-locks BE+ at +0.95R so users retain profits.</span>
                        </div>
                      </section>
                      <section className="gd-lane">
                        <header>
                          <i data-tone="ink"><Gift /></i>
                          <h3>4. Dual Fee Stream</h3>
                        </header>
                        <div className="gd-work-item">
                          <strong>Builder + Referral</strong>
                          <span className="gd-work-detail">Stack native Hyperliquid Builder Fees (3 bps) + 10% protocol referral kickbacks + Lighter DEX referral links.</span>
                        </div>
                      </section>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </main>
          <Dock active={view} select={setView} />
        </div>

        <footer className="gd-footer">
          <span>
            SnapPerp v1.0 · {updatedAt ? `3-DEX Sync ${new Date(updatedAt).toLocaleTimeString()}` : "Live Feed"}
          </span>
          <a href={backgroundCredit.href} target="_blank" rel="noreferrer">
            {backgroundCredit.label} <ArrowUpRight aria-hidden="true" />
          </a>
        </footer>
      </div>

      {modal === "search" && (
        <Dialog title="Jump to View" close={() => setModal(null)}>
          <div className="gd-quick-list">
            {views.map(({ id, label, description, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setView(id);
                  setModal(null);
                }}
              >
                <Icon aria-hidden="true" />
                <div>
                  <strong>{label}</strong>
                  <small>{description}</small>
                </div>
                <ChevronRight aria-hidden="true" />
              </button>
            ))}
          </div>
        </Dialog>
      )}

      {modal === "alerts" && (
        <Dialog title="Top Live 3-DEX Walls" close={() => setModal(null)}>
          <div className="gd-quick-list">
            {plans.slice(0, 4).map((p) => (
              <button
                key={p.market.symbol}
                type="button"
                onClick={() => {
                  setView("command");
                  setModal(null);
                }}
              >
                <Sparkles aria-hidden="true" />
                <div>
                  <strong>{p.market.side} {p.market.symbol} · {p.market.vibeTag}</strong>
                  <small>Entry ${p.entryPx} · SL ${p.slPx} (-${p.riskUsd}) · TP ${p.tpPx} (+${p.rewardUsd})</small>
                </div>
                <ArrowRight aria-hidden="true" />
              </button>
            ))}
          </div>
        </Dialog>
      )}

      {receiptPreview && (
        <Dialog
          title={`Scalp Receipt · ${receiptPreview.symbol}`}
          close={() => {
            setReceiptPreview(null);
            onDismissReceipt();
          }}
        >
          <div style={{ display: "grid", gap: 12 }}>
            {receiptImgUrl && (
              <img
                src={receiptImgUrl}
                alt="SnapPerp PnL Receipt"
                style={{ width: "100%", borderRadius: 16, border: "1px solid var(--gd-line)" }}
              />
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button type="button" className="gd-secondary" onClick={() => downloadReceiptPng(receiptPreview, myRefUrl)}>
                <Download aria-hidden="true" /> Download PNG
              </button>
              <button type="button" className="gd-primary" onClick={() => openXShareForTrade(receiptPreview, myRefUrl)}>
                <Share2 aria-hidden="true" /> Share to X
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export default GlassyDashboard;
