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
  ArrowDownLeft,
  ArrowDownRight,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronRight,
  CircleDollarSign,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Gift,
  LayoutDashboard,
  Lock,
  Moon,
  Plus,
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
import { type UserChainBalances } from "@/lib/funds";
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
  chainBalances: UserChainBalances | null;
  walletBusy: boolean;
  onConnectWallet: () => void;
  onEnableOneTap: () => Promise<void>;
  onApproveBuilder: () => Promise<void>;
  onBindReferrer: (code: string) => Promise<void>;
  onDepositHl: (amountUsd: number) => Promise<void>;
  onWithdrawHl: (amountUsd: number) => Promise<void>;
  onDepositLighter: (chain: "base" | "arbitrum", amountUsd: number) => Promise<void>;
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
  --gd-card: rgb(250 242 232 / 54%);
  --gd-card-light: rgb(255 251 245 / 40%);
  --gd-raised: rgb(255 249 243 / 86%);
  --gd-inner: rgb(255 250 245 / 44%);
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
  --gd-frame: rgb(42 31 29 / 56%);
  --gd-rail: rgb(45 32 30 / 64%);
  --gd-card: rgb(47 36 34 / 58%);
  --gd-card-light: rgb(106 88 81 / 30%);
  --gd-raised: rgb(80 67 61 / 86%);
  --gd-inner: rgb(78 61 56 / 54%);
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
.gd-surround { inline-size: min(calc(100% - 96px), 1320px); margin-inline: auto; padding-block: 20px 10px; }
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
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
  gap: 10px; min-block-size: 60px; border-radius: 999px; padding: 6px 10px 6px 14px;
}
.gd-brand { display: flex; align-items: center; gap: 10px; }
.gd-logo {
  inline-size: 36px; block-size: 36px; display: grid; place-items: center;
  border-radius: 50%; background: var(--gd-pick); color: var(--gd-pick-ink);
  box-shadow: inset 0 0 0 1px var(--gd-gloss), 0 2px 7px rgb(var(--gd-dark-shadow) / 12%);
}
.gd-logo svg { width: 19px; height: 19px; }
.gd-brand strong { display: block; font-size: 13px; letter-spacing: .15em; line-height: 1.1; font-weight: 880; }
.gd-brand small { display: block; margin-block-start: 2px; font-size: 10.5px; color: var(--gd-muted); }
.gd-top-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.gd-icon-button {
  position: relative; min-inline-size: 38px; min-block-size: 38px; display: inline-grid; place-items: center;
  border-radius: 999px; border: 1px solid var(--gd-line); padding: 0; background: var(--gd-inner);
}
.gd-icon-button:hover { background: var(--gd-raised); }
.gd-icon-button svg { width: 16px; height: 16px; stroke-width: 1.9; }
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
  block-size: max(610px, min(880px, calc(100svh - 155px)));
  overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--gd-line) transparent;
  border-radius: inherit; padding: clamp(18px, 2.2vw, 32px) clamp(22px, 2.8vw, 44px) 44px;
}
.gd-view-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px 18px; margin-block-end: 16px; flex-wrap: wrap; }
.gd-view-head h1 { font-size: clamp(26px, 3vw, 42px); font-weight: 800; line-height: 1.04; letter-spacing: -.052em; }
.gd-view-head p { color: var(--gd-muted); font-size: 13px; margin-block-start: 6px; }
.gd-view-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
.gd-period {
  display: inline-flex; align-items: center; padding: 3px; border-radius: 999px;
  border: 1px solid var(--gd-rim); background: var(--gd-inner); box-shadow: inset 0 1px 0 var(--gd-gloss);
}
.gd-period button {
  min-block-size: 34px; min-inline-size: 46px; border: 0; border-radius: 999px; background: transparent;
  padding: 0 11px; font-size: 11px; font-weight: 800; white-space: nowrap;
}
.gd-period button[aria-pressed="true"] { background: var(--gd-primary); color: var(--gd-primary-ink); }
.gd-primary, .gd-secondary, .gd-teal-btn, .gd-coral-btn {
  display: inline-flex; justify-content: center; align-items: center; gap: 7px;
  min-block-size: 40px; padding: 7px 14px;
  font-size: 12px; font-weight: 820; line-height: 1.2; border-radius: 999px; border: 1px solid transparent;
}
.gd-primary { background: var(--gd-primary); color: var(--gd-primary-ink); }
.gd-secondary { background: var(--gd-raised); border-color: var(--gd-rim); color: var(--gd-ink); }
.gd-teal-btn { background: linear-gradient(145deg, #1b7c66, #0b5142); color: #fff; border-color: rgb(185 245 228 / 38%); }
.gd-coral-btn { background: linear-gradient(145deg, #c14b33, #8f2d1b); color: #fff; border-color: rgb(255 204 190 / 35%); }
.gd-primary:hover, .gd-teal-btn:hover, .gd-coral-btn:hover { filter: brightness(1.08); }
.gd-secondary:hover { background: var(--gd-surface); }
.gd-primary svg, .gd-secondary svg, .gd-teal-btn svg, .gd-coral-btn svg { width: 14px; height: 14px; }
/* Clean Hero Strip */
.gd-hero-strip {
  display: grid; grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 0.72fr)); gap: 10px;
}
.gd-panel, .gd-metric {
  min-inline-size: 0; border: 1px solid var(--gd-rim); border-radius: 20px;
  background: linear-gradient(144deg, var(--gd-card-light), transparent 66%), var(--gd-card);
  box-shadow: inset 0 1px 1px var(--gd-edge-light), inset 0 -1px 1px var(--gd-edge-shade), 0 6px 18px rgb(var(--gd-dark-shadow) / 9%);
}
.gd-panel { padding: 16px; }
.gd-panel-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 8px 12px; margin-block-end: 12px; }
.gd-panel-head h2 { font-size: 15px; font-weight: 840; letter-spacing: -.025em; }
.gd-panel-head p { font-size: 11.5px; color: var(--gd-muted); margin-block-start: 3px; }
.gd-metric { display: flex; flex-direction: column; justify-content: space-between; min-block-size: 104px; padding: 12px 14px; }
.gd-metric[data-tone="teal"] {
  --gd-coral: #ffc8b8; --gd-teal: #b8f1dd; --gd-muted: #e4f5ef; color: #fff;
  border-color: rgb(196 248 231 / 55%);
  background: radial-gradient(ellipse at 5% -20%, #3a9381, transparent 68%), linear-gradient(145deg, #1e7461, #08443a);
}
.gd-metric-head { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 760; }
.gd-metric-value { font-size: clamp(22px, 2.2vw, 30px); font-weight: 850; letter-spacing: -.045em; line-height: 1.08; }
.gd-metric-caption { font-size: 10.5px; color: var(--gd-muted); font-weight: 700; display: flex; align-items: center; gap: 5px; }
.gd-status {
  --gd-status-color: var(--gd-graph-ink);
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 999px;
  font-size: 10.5px; font-weight: 820; background: color-mix(in srgb, var(--gd-status-color) 13%, var(--gd-inner));
  color: var(--gd-status-color); white-space: nowrap;
}
.gd-status[data-state="teal"] { --gd-status-color: var(--gd-teal); }
.gd-status[data-state="coral"] { --gd-status-color: var(--gd-coral); }
.gd-status[data-state="ochre"] { --gd-status-color: var(--gd-ochre); }
.gd-status i { inline-size: 6px; block-size: 6px; border-radius: 50%; background: currentColor; }
/* Ultra-Simple PM Scalp Cards */
.gd-scalp-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.gd-scalp-card {
  display: flex; flex-direction: column; justify-content: space-between; gap: 12px;
  border-radius: 22px; padding: 16px; border: 1px solid var(--gd-rim);
  background: linear-gradient(155deg, var(--gd-raised), var(--gd-inner));
  box-shadow: inset 0 1px 1px var(--gd-edge-light), 0 8px 22px rgb(var(--gd-dark-shadow) / 10%);
  transition: transform .18s ease, box-shadow .18s ease;
}
.gd-scalp-card:hover { transform: translateY(-3px); box-shadow: inset 0 1px 1px var(--gd-edge-light), 0 14px 30px rgb(var(--gd-dark-shadow) / 16%); }
.gd-coin-badge {
  inline-size: 38px; block-size: 38px; border-radius: 13px; display: grid; place-items: center;
  font-size: 12px; font-weight: 900; background: var(--gd-primary); color: var(--gd-primary-ink);
}
.gd-wall-meter { display: flex; height: 9px; border-radius: 999px; overflow: hidden; background: var(--gd-track); gap: 2px; }
.gd-wall-bid { background: var(--gd-teal); border-radius: 999px 0 0 999px; transition: width .4s ease; }
.gd-wall-ask { background: var(--gd-coral); border-radius: 0 999px 999px 0; transition: width .4s ease; }
.gd-payoff-box {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 12px; border-radius: 14px; background: var(--gd-card); border: 1px solid var(--gd-line);
}
.gd-payoff-box span { display: block; font-size: 9.5px; color: var(--gd-muted); font-weight: 700; }
.gd-payoff-box strong { display: block; font-size: 14px; font-weight: 860; margin-top: 2px; }
.gd-pos-row {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
  padding: 12px 14px; border-radius: 16px; border: 1px solid var(--gd-rim); background: var(--gd-inner);
}
.gd-pos-row + .gd-pos-row { margin-top: 8px; }
/* Funds Cards */
.gd-funds-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.gd-input-row { display: flex; gap: 8px; align-items: center; }
.gd-money-input {
  flex: 1; min-block-size: 42px; border-radius: 12px; border: 1px solid var(--gd-line);
  background: var(--gd-inner); padding: 0 12px; font-size: 15px; font-weight: 820;
}
.gd-streams { display: flex; border-radius: 12px; background: var(--gd-inner); padding: 9px 3px; }
.gd-streams div { flex: 1; min-inline-size: 0; padding: 0 8px; }
.gd-streams div + div { border-inline-start: 1px solid var(--gd-line); }
.gd-streams span { display: block; font-size: 9.5px; color: var(--gd-muted); }
.gd-streams strong { display: block; font-size: 12.5px; font-weight: 840; margin-top: 3px; }
/* Table, Chart, Dock, Modal */
.gd-table-scroll { max-inline-size: 100%; overflow: auto; scrollbar-width: thin; }
.gd-table-scroll table { inline-size: 100%; border-spacing: 0; text-align: start; }
.gd-table-scroll th, .gd-table-scroll td { padding: 9px 10px; text-align: start; white-space: nowrap; }
.gd-table-scroll th { background: var(--gd-inner); font-size: 10px; color: var(--gd-muted); font-weight: 800; }
.gd-table-scroll td { font-size: 11.5px; }
.gd-table-scroll tr + tr td { border-top: 1px solid var(--gd-line); }
.gd-revenue-main { display: grid; grid-template-columns: 50px minmax(0, 1fr); }
.gd-chart-y { display: flex; flex-direction: column; justify-content: space-between; font-size: 10px; color: var(--gd-muted); }
.gd-line-plot { position: relative; min-inline-size: 0; block-size: 196px; }
.gd-line-plot svg { display: block; width: 100%; height: 100%; overflow: visible; }
.gd-grid-line { stroke: var(--gd-grid); stroke-dasharray: 3 4; vector-effect: non-scaling-stroke; }
.gd-chart-path { fill: none; stroke: var(--gd-teal); stroke-width: 2.6; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.gd-dock { position: absolute; z-index: 3; display: flex; align-items: center; gap: 3px; padding: 4px; border-radius: 999px; }
.gd-dock-side { flex-direction: column; left: -24px; top: clamp(66px, 16vh, 150px); }
.gd-dock-bottom { left: 50%; bottom: -24px; translate: -50% 0; }
.gd-dock a {
  z-index: 1; position: relative; display: flex; gap: 6px; justify-content: center; align-items: center;
  min-inline-size: 44px; min-block-size: 44px; padding: 0 15px; border-radius: 999px;
  font-size: 11.5px; font-weight: 820; white-space: nowrap;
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
  transition: transform .34s cubic-bezier(.24, .89, .26, 1), width .34s cubic-bezier(.24, .89, .26, 1), height .34s cubic-bezier(.24, .89, .26, 1);
}
.gd-dock-side .gd-dock-text, .gd-dock-short { display: none; }
.gd-dock-tip {
  display: none; position: absolute; left: calc(100% + 7px); z-index: 1; pointer-events: none;
  color: var(--gd-ink); background: var(--gd-surface); padding: 6px 9px; border: 1px solid var(--gd-rim);
  border-radius: 7px; box-shadow: 0 3px 8px rgb(var(--gd-dark-shadow) / 17%);
}
.gd-dock-side a:is(:hover, :focus-visible) .gd-dock-tip { display: inline; }
.gd-footer { padding: 32px 3px 1px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.gd-footer > * { border-radius: 999px; padding: 5px 10px; color: var(--gd-ink); font-size: 10px; font-weight: 760; background: var(--gd-raised); display: flex; align-items: center; gap: 6px; }
.gd-dialog {
  max-inline-size: min(calc(100% - 26px), 460px); inline-size: 100%; border-radius: 24px;
  border: 1px solid var(--gd-rim); color: var(--gd-ink); padding: 0; background: var(--gd-surface);
  box-shadow: 0 20px 80px rgb(var(--gd-dark-shadow) / 38%);
}
.gd-dialog::backdrop { background: rgb(30 21 17 / 45%); backdrop-filter: blur(6px); }
.gd-dialog-inner { padding: 18px; }
.gd-dialog-inner > header { display: flex; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.gd-dialog-inner h2 { font-size: 20px; font-weight: 840; letter-spacing: -.04em; }
.gd-empty { padding: 12px 4px; color: var(--gd-muted); font-size: 12px; }
.gd-spin { animation: gd-spin-anim 1s linear infinite; }
@keyframes gd-spin-anim { to { transform: rotate(360deg); } }
@media (max-width: 1040px) {
  .gd-surround { inline-size: calc(100% - 64px); }
  .gd-hero-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gd-scalp-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gd-funds-grid { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 740px) {
  .gd-surround { padding-top: 10px; padding-bottom: calc(76px + env(safe-area-inset-bottom)); inline-size: calc(100% - 20px); }
  .gd-top { border-radius: 22px; padding: 8px 10px; }
  .gd-stage { border-radius: 22px; }
  .gd-stage-scroll { block-size: auto; padding: 14px 12px 18px; overflow: visible; }
  .gd-hero-strip, .gd-scalp-grid { grid-template-columns: minmax(0, 1fr); }
  .gd-dock-side { display: none; }
  .gd-dock-bottom { position: fixed; inset: auto 10px calc(9px + env(safe-area-inset-bottom)); translate: none; justify-content: space-between; }
  .gd-dock-bottom a { flex: 1; flex-direction: column; gap: 2px; padding: 3px 5px; min-block-size: 47px; font-size: 9.5px; }
  .gd-dock-bottom .gd-dock-text { display: none; }
  .gd-dock-bottom .gd-dock-short { display: inline; }
}
`;

const riskPresets = [1, 2, 5, 10] as const;
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format;
const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format;

type View = "play" | "funds" | "stats" | "earn";

const views = [
  {
    id: "play" as const,
    label: "Play & Scalp",
    short: "Play",
    icon: LayoutDashboard,
    description: "Pick your max risk ($1–$10), tap a live card, and let auto-SL & auto-TP handle the rest.",
  },
  {
    id: "funds" as const,
    label: "Deposit & Withdraw",
    short: "Funds",
    icon: Wallet,
    description: "100% non-custodial. Deposit to Lighter ($0 deposit & trading fees) or Hyperliquid Bridge2 directly from your own wallet.",
  },
  {
    id: "stats" as const,
    label: "Stats & Receipts",
    short: "Stats",
    icon: TrendingUp,
    description: "Track your Duolingo scalp streak, live equity curve, and shareable PnL receipt cards.",
  },
  {
    id: "earn" as const,
    label: "Earn & Referrals",
    short: "Earn",
    icon: Gift,
    description: "Share your link, earn Hyperliquid Builder & Referral USDC on every scalp, and project protocol revenue.",
  },
];

gsap.registerPlugin(useGSAP);

function Badge({ status, tone }: { status: string; tone?: "teal" | "coral" | "ochre" | "ink" }) {
  const s = status.toLowerCase();
  const state =
    tone ??
    (s.includes("long") || s.includes("buyer") || s.includes("win") || s.includes("1-tap") || s.includes("active") || s.includes("be+")
      ? "teal"
      : s.includes("short") || s.includes("seller") || s.includes("loss") || s.includes("tilt")
        ? "coral"
        : s.includes("demo") || s.includes("paper") || s.includes("$0")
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
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="gd-panel" data-gd-enter>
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
      aria-label={side ? "Quick navigation" : "Main navigation"}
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
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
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

function SimpleEquityChart({ history }: { history: Array<{ t: number; equity: number }> }) {
  const fillId = `eq-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ptsRaw = history.length >= 2 ? history.slice(-14) : [{ t: Date.now() - 60_000, equity: 1000 }, { t: Date.now(), equity: 1000 }];
  const vals = ptsRaw.map((p) => p.equity);
  const low = Math.min(...vals) - Math.max(2, (Math.max(...vals) - Math.min(...vals)) * 0.25);
  const high = Math.max(...vals) + Math.max(2, (Math.max(...vals) - Math.min(...vals)) * 0.25);
  const span = Math.max(1, high - low);
  const w = 600;
  const h = 192;
  const pts: [number, number][] = vals.map((v, i) => [(i * w) / Math.max(1, vals.length - 1), h - ((v - low) / span) * h]);
  const line = pts.reduce((acc, [x, y], i) => {
    if (i === 0) return `M ${x} ${y}`;
    const [px, py] = pts[i - 1];
    const mid = (x + px) / 2;
    return `${acc} C ${mid} ${py}, ${mid} ${y}, ${x} ${y}`;
  }, "");
  const ticks = [high, low + span * 0.5, low];

  return (
    <div className="gd-revenue-main">
      <div className="gd-chart-y">
        {ticks.map((v, i) => (
          <span key={i}>{usd0(v)}</span>
        ))}
      </div>
      <div className="gd-line-plot">
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--gd-teal)" stopOpacity=".30" />
              <stop offset="1" stopColor="var(--gd-teal)" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {ticks.map((_, i) => (
            <line key={i} className="gd-grid-line" x1="0" x2={w} y1={(h * i) / 2} y2={(h * i) / 2} />
          ))}
          <path d={`${line} L ${w} ${h} H 0 Z`} fill={`url(#${fillId})`} />
          <path className="gd-chart-path" d={line} />
        </svg>
      </div>
    </div>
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
  backgroundCredit = { label: "SnapPerp · Self-Custody Web3", href: "https://github.com/Satyam-10124/snapperp" },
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
  chainBalances,
  walletBusy,
  onConnectWallet,
  onEnableOneTap,
  onApproveBuilder,
  onBindReferrer,
  onDepositHl,
  onWithdrawHl,
  onDepositLighter,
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
  const [view, setView] = useState<View>("play");
  const [theme, setTheme] = useState(initialTheme);
  const [bgSrc, setBgSrc] = useState(backgroundImage);
  const [showAllCards, setShowAllCards] = useState(false);
  const [snappingCoin, setSnappingCoin] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<ClosedScalpRecord | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [refInput, setRefInput] = useState(incomingRef || DEFAULT_REFERRAL_CODE);

  // Funds tab inputs
  const [lighterChain, setLighterChain] = useState<"base" | "arbitrum">("base");
  const [lighterAmt, setLighterAmt] = useState("25");
  const [hlDepAmt, setHlDepAmt] = useState("25");
  const [hlWithAmt, setHlWithAmt] = useState("10");

  // Revenue calculator
  const [calcUsers, setCalcUsers] = useState(1000);
  const [calcVolPerUser, setCalcVolPerUser] = useState(5000);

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
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, stagger: 0.035, duration: 0.36, ease: "power3.out", clearProps: "transform,opacity" }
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
  const displayUpnl = mode === "LIVE" && hlAccount ? hlAccount.totalUpnl : paperUpnl;
  const appOrigin = typeof window !== "undefined" ? window.location.origin : "https://snapperp.xyz";
  const myRefCode = hlAccount ? hlAccount.address.slice(2, 8).toUpperCase() : DEFAULT_REFERRAL_CODE;
  const myRefUrl = `${appOrigin}/?ref=${myRefCode}`;

  const plans = markets.map((m) => buildScalpPlan(m, riskUsd));
  const visiblePlans = showAllCards ? plans.slice(0, 6) : plans.slice(0, 3);
  const currentView = views.find((v) => v.id === view)!;

  const dailyVol = calcUsers * calcVolPerUser;
  const dailyBuilderUsd = (dailyVol * BUILDER_FEE_BPS) / 10_000;
  const monthlyBuilderUsd = dailyBuilderUsd * 30;

  const handleSnap = async (plan: ComputedScalpPlan) => {
    setSnappingCoin(plan.market.symbol);
    try {
      await onSnapScalp(plan);
    } finally {
      setSnappingCoin(null);
    }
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
              <small>Tap-to-Scalp · Self-Custody Perps</small>
            </div>
          </div>

          <div className="gd-top-actions">
            <div className="gd-period" role="group" aria-label="Account mode">
              <button type="button" aria-pressed={mode === "PAPER"} onClick={() => onModeChange("PAPER")}>
                Demo $1k
              </button>
              <button type="button" aria-pressed={mode === "LIVE"} onClick={() => onModeChange("LIVE")}>
                Real USDC
              </button>
            </div>
            <button type="button" className="gd-teal-btn" style={{ minBlockSize: 38 }} onClick={() => setView("funds")}>
              <Plus aria-hidden="true" /> Deposit
            </button>
            <button
              type="button"
              className={hlAccount ? "gd-secondary" : "gd-primary"}
              style={{ minBlockSize: 38 }}
              onClick={onConnectWallet}
              disabled={walletBusy}
            >
              <Wallet aria-hidden="true" />
              {hlAccount ? `${hlAccount.address.slice(0, 6)}...${hlAccount.address.slice(-4)}` : "Connect"}
            </button>
            <button type="button" className="gd-icon-button" title="Refresh prices" onClick={onRefresh}>
              <RefreshCw className={refreshing ? "gd-spin" : ""} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="gd-icon-button"
              title="Switch light/dark glass"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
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
                  {view === "play" && (
                    <>
                      <div className="gd-period" role="group" aria-label="Max risk per tap">
                        {riskPresets.map((r) => (
                          <button key={r} type="button" aria-pressed={riskUsd === r} onClick={() => onRiskChange(r)}>
                            Risk ${r}
                          </button>
                        ))}
                      </div>
                      {mode === "PAPER" && (
                        <button type="button" className="gd-secondary" onClick={onResetPaper}>
                          <RotateCcw aria-hidden="true" /> Reset
                        </button>
                      )}
                    </>
                  )}
                  {view === "stats" && (
                    <button
                      type="button"
                      className="gd-primary"
                      onClick={() =>
                        saveCsv("snapperp-trades.csv", [
                          ["ID", "Mode", "Coin", "Side", "Entry", "Exit", "PnL", "R", "Reason"],
                          ...paper.closedTrades.map((t) => [
                            t.id,
                            t.mode,
                            t.symbol,
                            t.side,
                            t.entryPx,
                            t.exitPx,
                            t.pnlUsd,
                            t.rMultiple,
                            t.reason,
                          ]),
                        ])
                      }
                    >
                      <ArrowDownToLine aria-hidden="true" /> Export CSV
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
                    fontWeight: 780,
                  }}
                >
                  <span>{statusBanner.text}</span>
                  <button type="button" className="gd-secondary" style={{ minBlockSize: 28, padding: "2px 10px" }} onClick={onClearBanner}>
                    OK
                  </button>
                </div>
              )}

              <div ref={content} key={view}>
                {view === "play" && (
                  <div style={{ display: "grid", gap: 14 }}>
                    {/* Simple 1-row Hero Strip */}
                    <div className="gd-hero-strip">
                      <article className="gd-metric" data-tone="teal" data-gd-enter>
                        <div className="gd-metric-head">
                          <span>{mode === "LIVE" ? "Hyperliquid Balance" : "Demo Play Balance"}</span>
                          <Badge status={mode === "LIVE" ? (hlAccount?.oneTapEnabled ? "1-Tap Active" : "Real USDC") : "Free Demo"} />
                        </div>
                        <strong className="gd-metric-value" style={{ fontSize: "clamp(28px, 3vw, 40px)" }}>
                          {usd2(displayEquity)}
                        </strong>
                        <div className="gd-metric-caption">
                          <span>Live PnL: {displayUpnl >= 0 ? `+${usd2(displayUpnl)}` : usd2(displayUpnl)}</span>
                          <span>·</span>
                          <span>Lighter L2: {usd2(chainBalances?.lighterCollateral ?? 0)}</span>
                        </div>
                      </article>

                      <article className="gd-metric" data-gd-enter>
                        <div className="gd-metric-head">
                          <span>Streak</span>
                          <Flame size={15} />
                        </div>
                        <strong className="gd-metric-value">{paper.streak} 🔥</strong>
                        <div className="gd-metric-caption">Best {paper.bestStreak} · Lv.{level.level} {level.tier}</div>
                      </article>

                      <article className="gd-metric" data-gd-enter>
                        <div className="gd-metric-head">
                          <span>Win Rate</span>
                          <Trophy size={15} />
                        </div>
                        <strong className="gd-metric-value">{totalTrades ? `${winRate.toFixed(0)}%` : "Ready"}</strong>
                        <div className="gd-metric-caption">{totalTrades ? `${wins}W / ${totalTrades - wins}L` : "Auto 2.0R bracket"}</div>
                      </article>

                      <article className="gd-metric" data-gd-enter>
                        <div className="gd-metric-head">
                          <span>Anti-Tilt</span>
                          <ShieldCheck size={15} />
                        </div>
                        <strong className="gd-metric-value">${riskUsd} Max</strong>
                        <div className="gd-metric-caption">
                          {paper.antiTiltActive ? "Shield cooled size to $1" : "Strict scalp stop"}
                        </div>
                      </article>
                    </div>

                    {/* 1-Tap Session Key Prompt when in Real USDC mode */}
                    {mode === "LIVE" && (!hlAccount || !hlAccount.oneTapEnabled) && (
                      <div
                        className="gd-pos-row"
                        style={{ background: "var(--gd-raised)", borderColor: "var(--gd-teal)" }}
                        data-gd-enter
                      >
                        <div>
                          <strong style={{ fontSize: 13 }}>
                            {hlAccount ? "Enable 1-Tap Zero-Popup Trading" : "Ready for Real USDC Scalping?"}
                          </strong>
                          <p style={{ fontSize: 11.5, color: "var(--gd-muted)", marginTop: 2 }}>
                            {hlAccount
                              ? "Sign once to activate a browser-only session key (trading only — can never withdraw) + 3 bps Builder Code."
                              : "Connect MetaMask or Rabby — deposit with $0 fee via Lighter or Hyperliquid Bridge2. Your funds never leave your own account."}
                          </p>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          {!hlAccount ? (
                            <button type="button" className="gd-teal-btn" onClick={onConnectWallet} disabled={walletBusy}>
                              <Wallet aria-hidden="true" /> Connect Wallet
                            </button>
                          ) : (
                            <button type="button" className="gd-teal-btn" onClick={onEnableOneTap} disabled={walletBusy}>
                              <Zap aria-hidden="true" /> Enable 1-Tap Trading
                            </button>
                          )}
                          <button type="button" className="gd-secondary" onClick={() => setView("funds")}>
                            Deposit USDC
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Cute Ultra-Simple 3-DEX Scalp Cards */}
                    <Panel
                      title="Best Scalps Right Now"
                      subtitle={`Live orderbook walls across Binance, Hyperliquid & Lighter · tap any card to open a protected $${riskUsd} risk trade`}
                      action={
                        <button
                          type="button"
                          className="gd-secondary"
                          style={{ minBlockSize: 32, padding: "4px 12px" }}
                          onClick={() => setShowAllCards((v) => !v)}
                        >
                          {showAllCards ? "Show Top 3" : `See All ${Math.min(6, plans.length)}`}
                        </button>
                      }
                    >
                      {!visiblePlans.length ? (
                        <p className="gd-empty">Reading live orderbooks across Binance, Hyperliquid, and Lighter...</p>
                      ) : (
                        <div className="gd-scalp-grid">
                          {visiblePlans.map((plan) => {
                            const m = plan.market;
                            const isLong = m.side === "LONG";
                            const buyerPct = Math.max(15, Math.min(85, Math.round(50 + m.compositeWallPct / 2)));
                            const busy = snappingCoin === m.symbol;
                            const plainSignal = isLong
                              ? `Strong Buyers (${buyerPct}%)`
                              : `Heavy Sellers (${100 - buyerPct}%)`;
                            return (
                              <article className="gd-scalp-card" key={m.symbol}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                                    <span className="gd-coin-badge">{m.symbol}</span>
                                    <div>
                                      <strong style={{ display: "block", fontSize: 16, fontWeight: 860 }}>
                                        ${m.livePx.toLocaleString(undefined, { maximumFractionDigits: m.pxDecimals })}
                                      </strong>
                                      <small style={{ fontSize: 11, color: "var(--gd-muted)" }}>
                                        24h {m.chg24hPct >= 0 ? "+" : ""}{m.chg24hPct}%
                                      </small>
                                    </div>
                                  </div>
                                  <Badge status={plainSignal} tone={isLong ? "teal" : "coral"} />
                                </div>

                                <div>
                                  <div className="gd-wall-meter">
                                    <span className="gd-wall-bid" style={{ width: `${buyerPct}%` }} />
                                    <span className="gd-wall-ask" style={{ width: `${100 - buyerPct}%` }} />
                                  </div>
                                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--gd-muted)", marginTop: 5 }}>
                                    <span>Buyers {buyerPct}%</span>
                                    <span>Sellers {100 - buyerPct}%</span>
                                  </div>
                                </div>

                                <div className="gd-payoff-box">
                                  <div>
                                    <span>Max Loss (Auto SL)</span>
                                    <strong style={{ color: "var(--gd-coral)" }}>-${plan.riskUsd.toFixed(2)}</strong>
                                  </div>
                                  <ArrowRight size={16} style={{ color: "var(--gd-muted)" }} />
                                  <div style={{ textAlign: "end" }}>
                                    <span>Target Win ({plan.rr}R)</span>
                                    <strong style={{ color: "var(--gd-teal)" }}>+${plan.rewardUsd.toFixed(2)}</strong>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  className={isLong ? "gd-teal-btn" : "gd-coral-btn"}
                                  style={{ minBlockSize: 44, fontSize: 13 }}
                                  disabled={busy}
                                  onClick={() => handleSnap(plan)}
                                >
                                  <Sparkles aria-hidden="true" />
                                  {busy ? "Snapping..." : isLong ? `Go Long ${m.symbol}` : `Go Short ${m.symbol}`}
                                </button>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </Panel>

                    {/* Open Trades Tray */}
                    <Panel
                      title={mode === "LIVE" ? "Your Live Hyperliquid Trades" : "Your Live Demo Trades"}
                      subtitle="Auto-SL, Auto-TP & Breakeven+ profit lock · tap Cash Out anytime to mint your PnL card"
                    >
                      {mode === "PAPER" ? (
                        paper.openPositions.length === 0 ? (
                          <p className="gd-empty">No open trades — tap any card above to take a 1-tap protected scalp!</p>
                        ) : (
                          paper.openPositions.map((pos) => {
                            const px = mids[pos.symbol] || pos.entryPx;
                            const uPnl = (pos.side === "LONG" ? px - pos.entryPx : pos.entryPx - px) * pos.size;
                            return (
                              <div className="gd-pos-row" key={pos.id}>
                                <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                                  <Badge status={`${pos.side} ${pos.symbol}`} />
                                  <strong>Entry ${pos.entryPx} → Now ${px.toPrecision(5)}</strong>
                                  <span style={{ fontSize: 11, color: "var(--gd-muted)" }}>SL ${pos.slPx} · TP ${pos.tpPx}</span>
                                  {pos.beLocked && <Badge status="Profit Locked" tone="teal" />}
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                                  <strong style={{ fontSize: 15, color: uPnl >= 0 ? "var(--gd-teal)" : "var(--gd-coral)" }}>
                                    {uPnl >= 0 ? `+${usd2(uPnl)}` : usd2(uPnl)}
                                  </strong>
                                  {!pos.beLocked && uPnl > 0 && (
                                    <button type="button" className="gd-secondary" onClick={() => onLockPaperBe(pos.id)}>
                                      <Lock aria-hidden="true" /> Lock BE+
                                    </button>
                                  )}
                                  <button type="button" className="gd-primary" onClick={() => onClosePaper(pos)}>
                                    Cash Out & Flex
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )
                      ) : !hlAccount || hlAccount.positions.length === 0 ? (
                        <p className="gd-empty">
                          {hlAccount ? "No live positions open. Tap any card above to fire a 1-tap L1 bracket!" : "Connect your wallet to trade live USDC."}
                        </p>
                      ) : (
                        hlAccount.positions.map((pos) => (
                          <div className="gd-pos-row" key={pos.coin}>
                            <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                              <Badge status={`${pos.side} ${pos.coin}`} />
                              <strong>{pos.size} {pos.coin} @ ${pos.entryPx} ({pos.leverage}x)</strong>
                              <span style={{ fontSize: 11, color: "var(--gd-muted)" }}>Now ${pos.markPx}</span>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                              <strong style={{ fontSize: 15, color: pos.uPnL >= 0 ? "var(--gd-teal)" : "var(--gd-coral)" }}>
                                {pos.uPnL >= 0 ? `+${usd2(pos.uPnL)}` : usd2(pos.uPnL)}
                              </strong>
                              {pos.uPnL > 0 && (
                                <button type="button" className="gd-secondary" onClick={() => onLockLiveBe(pos)}>
                                  <Lock aria-hidden="true" /> Lock BE+
                                </button>
                              )}
                              <button type="button" className="gd-primary" onClick={() => onCloseLive(pos)}>
                                Cash Out
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </Panel>
                  </div>
                )}

                {view === "funds" && (
                  <div style={{ display: "grid", gap: 14 }}>
                    {/* Non-custodial Balances Overview */}
                    <Panel
                      title="Your Self-Custody Wallet Balances"
                      subtitle="100% user-owned accounts. SnapPerp NEVER touches or commingles user funds."
                      action={
                        !hlAccount ? (
                          <button type="button" className="gd-primary" onClick={onConnectWallet} disabled={walletBusy}>
                            <Wallet aria-hidden="true" /> Connect Wallet
                          </button>
                        ) : (
                          <Badge status={`${hlAccount.address.slice(0, 6)}...${hlAccount.address.slice(-4)}`} tone="teal" />
                        )
                      }
                    >
                      <div className="gd-streams">
                        <div>
                          <span>Base USDC</span>
                          <strong>{usd2(chainBalances?.baseUsdc ?? 0)}</strong>
                        </div>
                        <div>
                          <span>Arbitrum USDC</span>
                          <strong>{usd2(chainBalances?.arbUsdc ?? 0)}</strong>
                        </div>
                        <div>
                          <span>Lighter L2 (0% Fees)</span>
                          <strong style={{ color: "var(--gd-teal)" }}>{usd2(chainBalances?.lighterCollateral ?? 0)}</strong>
                        </div>
                        <div>
                          <span>Hyperliquid L1</span>
                          <strong style={{ color: "var(--gd-teal)" }}>{usd2(hlAccount?.accountValue ?? 0)}</strong>
                        </div>
                      </div>
                    </Panel>

                    <div className="gd-funds-grid">
                      {/* Rail 1: Lighter L2 ($0 Deposit Fee + 0.00% Trading Fees!) */}
                      <Panel
                        title="Lighter L2 — $0 Deposit & 0% Trade Fees"
                        subtitle="Bridge Base or Arbitrum USDC straight into your own Lighter L2 account via Relay (~$0.03 gas, $0 protocol fee)"
                        action={<Badge status="$0 Deposit Fee" tone="teal" />}
                      >
                        <div style={{ display: "grid", gap: 11 }}>
                          <div className="gd-period" role="group" aria-label="Source chain">
                            <button type="button" aria-pressed={lighterChain === "base"} onClick={() => setLighterChain("base")}>
                              From Base USDC
                            </button>
                            <button type="button" aria-pressed={lighterChain === "arbitrum"} onClick={() => setLighterChain("arbitrum")}>
                              From Arbitrum USDC
                            </button>
                          </div>

                          <div className="gd-input-row">
                            <input
                              type="number"
                              min={2}
                              step={1}
                              className="gd-money-input"
                              value={lighterAmt}
                              onChange={(e) => setLighterAmt(e.target.value)}
                              placeholder="Amount USD"
                            />
                            <button
                              type="button"
                              className="gd-teal-btn"
                              disabled={!hlAccount || walletBusy}
                              onClick={() => onDepositLighter(lighterChain, Number(lighterAmt))}
                            >
                              <ArrowDownLeft aria-hidden="true" /> Deposit to Lighter
                            </button>
                          </div>

                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            {["4", "10", "25", "50", "100"].map((v) => (
                              <button key={v} type="button" className="gd-secondary" style={{ minBlockSize: 30, padding: "2px 11px" }} onClick={() => setLighterAmt(v)}>
                                ${v}
                              </button>
                            ))}
                          </div>

                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
                            <a href={LIGHTER_REF_URL} target="_blank" rel="noreferrer" className="gd-secondary">
                              Open Lighter ($0 Standard Withdraw) <ExternalLink aria-hidden="true" />
                            </a>
                          </div>
                          <small style={{ color: "var(--gd-muted)", fontSize: 10.5 }}>
                            Tip: On Lighter, always choose Standard (Secure) L1 Withdraw for $0 protocol fee instead of $1 Fast Withdraw.
                          </small>
                        </div>
                      </Panel>

                      {/* Rail 2: Hyperliquid L1 Direct Deposit & Withdraw */}
                      <Panel
                        title="Hyperliquid L1 — Instant 1-Tap Execution"
                        subtitle="Deposit Arbitrum USDC directly to official Bridge2 ($5 min, <60s) or withdraw anytime via withdraw3"
                        action={<Badge status={hlAccount?.oneTapEnabled ? "1-Tap Ready" : "Self-Custody"} tone="teal" />}
                      >
                        <div style={{ display: "grid", gap: 11 }}>
                          <div>
                            <small style={{ display: "block", marginBottom: 5, fontWeight: 760 }}>Deposit Arbitrum USDC → Hyperliquid</small>
                            <div className="gd-input-row">
                              <input
                                type="number"
                                min={5}
                                step={5}
                                className="gd-money-input"
                                value={hlDepAmt}
                                onChange={(e) => setHlDepAmt(e.target.value)}
                              />
                              <button
                                type="button"
                                className="gd-teal-btn"
                                disabled={!hlAccount || walletBusy}
                                onClick={() => onDepositHl(Number(hlDepAmt))}
                              >
                                <ArrowDownLeft aria-hidden="true" /> Deposit HL
                              </button>
                            </div>
                          </div>

                          <div>
                            <small style={{ display: "block", marginBottom: 5, fontWeight: 760 }}>
                              Withdraw Hyperliquid → Your Arbitrum Wallet (Available: {usd2(hlAccount?.withdrawable ?? 0)})
                            </small>
                            <div className="gd-input-row">
                              <input
                                type="number"
                                min={2}
                                step={5}
                                className="gd-money-input"
                                value={hlWithAmt}
                                onChange={(e) => setHlWithAmt(e.target.value)}
                              />
                              <button
                                type="button"
                                className="gd-primary"
                                disabled={!hlAccount || walletBusy}
                                onClick={() => onWithdrawHl(Number(hlWithAmt))}
                              >
                                <ArrowUpRight aria-hidden="true" /> Withdraw
                              </button>
                            </div>
                          </div>

                          <button type="button" className="gd-secondary" disabled={!hlAccount || walletBusy} onClick={onEnableOneTap}>
                            <Zap aria-hidden="true" />
                            {hlAccount?.oneTapEnabled ? "1-Tap Session Key Active (Zero Popups)" : "Enable 1-Tap Zero-Popup Session Key"}
                          </button>
                        </div>
                      </Panel>
                    </div>
                  </div>
                )}

                {view === "stats" && (
                  <div style={{ display: "grid", gap: 14 }}>
                    <Panel title="Scalp Equity Curve" subtitle="Every snapped trade updates your live equity & streak">
                      <SimpleEquityChart history={paper.equityHistory} />
                    </Panel>

                    <Panel title="Closed Trades & Cute PnL Receipts" subtitle="Tap Receipt on any trade to download PNG or flex on X">
                      <div className="gd-table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Trade</th>
                              <th>Entry → Exit</th>
                              <th>Result</th>
                              <th>Reason</th>
                              <th>Share</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paper.closedTrades.map((t) => (
                              <tr key={t.id}>
                                <td><strong>{t.side} {t.symbol}</strong></td>
                                <td>${t.entryPx} → ${t.exitPx}</td>
                                <td style={{ color: t.pnlUsd >= 0 ? "var(--gd-teal)" : "var(--gd-coral)", fontWeight: 840 }}>
                                  {t.pnlUsd >= 0 ? "+" : ""}{usd2(t.pnlUsd)} ({t.rMultiple >= 0 ? "+" : ""}{t.rMultiple}R)
                                </td>
                                <td>{t.reason}</td>
                                <td>
                                  <button type="button" className="gd-secondary" style={{ minBlockSize: 28, padding: "2px 10px" }} onClick={() => setReceiptPreview(t)}>
                                    <Share2 aria-hidden="true" /> Receipt
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {paper.closedTrades.length === 0 && <p className="gd-empty">No closed scalps yet — close a trade to mint your first receipt!</p>}
                    </Panel>
                  </div>
                )}

                {view === "earn" && (
                  <div className="gd-funds-grid">
                    <Panel
                      title="Share & Earn Real USDC"
                      subtitle="Every live scalp routes through your Hyperliquid Builder Code (3 bps) + 10% protocol referral rewards"
                      action={<Badge status={hlAccount?.builderApproved ? "Builder Active" : `${BUILDER_FEE_BPS} bps`} tone="teal" />}
                    >
                      <div style={{ display: "grid", gap: 11 }}>
                        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                          <code style={{ fontSize: 11.5, background: "var(--gd-inner)", padding: "8px 10px", borderRadius: 10, flex: 1 }}>
                            {myRefUrl}
                          </code>
                          <button
                            type="button"
                            className="gd-primary"
                            onClick={() => {
                              navigator.clipboard?.writeText(myRefUrl);
                              setCopiedRef(true);
                              setTimeout(() => setCopiedRef(false), 1800);
                            }}
                          >
                            {copiedRef ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                            {copiedRef ? "Copied!" : "Copy"}
                          </button>
                        </div>

                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button type="button" className="gd-teal-btn" disabled={!hlAccount || walletBusy} onClick={onApproveBuilder}>
                            <ShieldCheck aria-hidden="true" /> Approve {BUILDER_FEE_BPS} bps Builder
                          </button>
                        </div>

                        <div className="gd-input-row">
                          <input
                            type="text"
                            className="gd-money-input"
                            style={{ fontSize: 12.5 }}
                            value={refInput}
                            onChange={(e) => setRefInput(e.target.value)}
                            placeholder="Referral code"
                          />
                          <button type="button" className="gd-secondary" disabled={!hlAccount || walletBusy} onClick={() => onBindReferrer(refInput)}>
                            Bind Code
                          </button>
                        </div>
                        <small style={{ color: "var(--gd-muted)", fontSize: 10.5 }}>
                          Builder Treasury: <code>{BUILDER_ADDRESS}</code>
                        </small>
                      </div>
                    </Panel>

                    <Panel title="Viral Scale Revenue Calculator" subtitle="Non-custodial Builder Code USDC earnings as user volume scales">
                      <div style={{ display: "grid", gap: 12 }}>
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                            <span>Daily Active Scalpers</span>
                            <strong>{calcUsers.toLocaleString()} users</strong>
                          </div>
                          <input
                            type="range"
                            min={100}
                            max={10000}
                            step={100}
                            value={calcUsers}
                            onChange={(e) => setCalcUsers(Number(e.target.value))}
                            style={{ width: "100%", marginTop: 6 }}
                          />
                        </div>
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                            <span>Avg Daily Volume / User</span>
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
                            <strong>${(dailyVol / 1e6).toFixed(1)}M</strong>
                          </div>
                          <div>
                            <span>Daily USDC</span>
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
                )}
              </div>
            </div>
          </main>
          <Dock active={view} select={setView} />
        </div>

        <footer className="gd-footer">
          <span>
            SnapPerp v1.1 · {updatedAt ? `3-DEX Live ${new Date(updatedAt).toLocaleTimeString()}` : "Live Feed"}
          </span>
          <a href={backgroundCredit.href} target="_blank" rel="noreferrer">
            {backgroundCredit.label} <ArrowUpRight aria-hidden="true" />
          </a>
        </footer>
      </div>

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
                <Download aria-hidden="true" /> Save PNG
              </button>
              <button type="button" className="gd-primary" onClick={() => openXShareForTrade(receiptPreview, myRefUrl)}>
                <Share2 aria-hidden="true" /> Share on X
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export default GlassyDashboard;
