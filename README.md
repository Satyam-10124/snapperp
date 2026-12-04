# SnapPerp — Cute 1-Tap Perp Scalper

> **Live at [snapperp.tech](https://snapperp.tech) — Neo-cute Web3 sticker perp scalper with swipeable 3-DEX order-book wall cards (Binance + Hyperliquid + Lighter), instant `$1,000` play-money practice, 1-tap non-custodial Hyperliquid L1 execution, `$0`-fee Lighter Relay deposits, and shareable PnL win receipts.**

![License](https://img.shields.io/badge/license-MIT-146b4c)
![Stack](https://img.shields.io/badge/React%2018-TypeScript%20%7C%20Tailwind%20%7C%20Motion%20%7C%20viem-16122b)
![DEX](https://img.shields.io/badge/Hyperliquid%20L1%20%2B%20Lighter%20L2-Non--Custodial-3ddc97)

## What's Inside (`v4.0.0`)
- **Privy 1-Tap Smartphone Login (`@privy-io/react-auth`):** Instant mobile login via **Email OTP, Google, Telegram, or Wallet** with automatic non-custodial embedded wallets — PLUS EIP-6963 browser wallet auto-discovery & WalletConnect v2 QR!
- **Lighter L2 0.00%-Fee Execution + Hyperliquid L1:** Trade directly on **Lighter L2 with 0.00% maker & 0.00% taker fees** (via your own browser-local trading-only API key index `3–254`, atomic native OCO SL/TP, 1-tap BE+ ratchet, and 1-tap close) OR on **Hyperliquid L1 Unified Account**!
- **100% Isolated Practice Arena vs Real Money Desk:** Two completely distinct visual themes (Lilac/Lemon Practice Arena vs Mint-Emerald/Obsidian Real Money Desk) and completely separate datasets (`Practice` snaps/stats/receipts/leaderboard NEVER mix with `Real Money` snaps/stats/receipts/leaderboard!).
- **Official TradingView Lightweight Charts v5 (`CandleChart`):** Powered directly by real Hyperliquid L1 candles (`150` bars, `1m / 5m / 15m / 1h`) with **2-second live candle ticking**, real TradingView `TP / SL / Entry` price lines, touch zoom/pan, and a 1-tap `TV Pro` full-indicator switch!
- **Exact On-Chain Hyperliquid Fill Accounting:** Parses actual L1 IOC `avgPx`/`totalSz` on entry, auto-cancels leftover reduce-only SL/TP triggers on manual close, reconciles exchange-triggered SL/TP fills via `userFillsByTime`, displays sub-cent precision (`+$0.031` gross + exact L1 fees + net PnL), and includes a verified **`HL Fills`** table tab!
- **SQLite WAL User Management & Product Engine (`db.mjs`):** Mode-isolated user stats (`paperStats` vs `liveStats`), editable handles, seamless guest-to-wallet merge, referral tracking, and shareable public snap receipt permalinks (`https://snapperp.tech/?snap=SP-...`).
- **Live 3-DEX Order-Book Tug-of-War:** Server-side `/api/walls` aggregates real-time bid/ask walls and 5m taker flow across **Binance Futures**, **Hyperliquid L2**, and **Lighter L2** across 8 liquid perps (`BTC`, `ETH`, `SOL`, `HYPE`, `ZEC`, `SUI`, `AAVE`, `AVAX`).
- **Ted's Guarding Room (`Live`):** Live ticking PnL with a **3-Rung Profit Ratchet Ladder** (`Cut risk` → `Lock BE+` → `Trail profit`) and 1-tap `Lock BE+` / `Close Now` on both Practice and real Hyperliquid L1 positions.
- **Viral Win Receipt Studio (`Wins`):** Dark-ink showcase with `3×` retina PNG export (`html-to-image`), native share, and 1-tap posting to **X**, **Telegram**, and **Farcaster** with personal referral links (`/?ref=CODE`).
- **Non-Custodial Wallet & Funding Hub (`Wallet`):**
  - Instant **$1,000 Practice Mode** + Daily 3-Win Challenge + XP Levels (`Paper Cub → HyperWhale`).
  - **1-Tap Zero-Popup Session Agent** (`approveAgent` — trading-only ephemeral key stored strictly in browser `sessionStorage`, can never withdraw) + native **Hyperliquid Builder Codes** (`3 bps`) & **Referral Binding**.
  - Built-in non-custodial **Deposit & Withdraw**: Base/Arbitrum USDC → **Lighter L2** (`$0` deposit fee, `~$0.02` Relay) or **Hyperliquid Perps**, plus direct `withdraw3` back to Arbitrum.

## Quick Start

```bash
git clone https://github.com/Satyam-10124/snapperp.git
cd snapperp
cp .env.example .env
npm install
npm run dev
```

### Environment Variables (`.env`)
```env
VITE_BUILDER_ADDRESS=0xYourPublicTreasuryWalletAddress
VITE_BUILDER_FEE_BPS=3
VITE_HL_REFERRAL_CODE=SNAPPERP
VITE_LIGHTER_REF_URL=https://app.lighter.xyz
VITE_APP_URL=https://snapperp.tech
```
*(Only public addresses belong in `.env` — **never** place private keys in frontend env vars.)*

### Production Build & Server
```bash
npm run build
PORT=8790 npm run serve
```

## License
MIT
