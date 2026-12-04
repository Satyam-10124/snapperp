# SnapPerp — Cute 1-Tap Perp Scalper

> **Live at [snapperp.tech](https://snapperp.tech) — Neo-cute Web3 sticker perp scalper with swipeable 3-DEX order-book wall cards (Binance + Hyperliquid + Lighter), instant `$1,000` play-money practice, 1-tap non-custodial Hyperliquid L1 execution, `$0`-fee Lighter Relay deposits, and shareable PnL win receipts.**

![License](https://img.shields.io/badge/license-MIT-146b4c)
![Stack](https://img.shields.io/badge/React%2018-TypeScript%20%7C%20Tailwind%20%7C%20Motion%20%7C%20viem-16122b)
![DEX](https://img.shields.io/badge/Hyperliquid%20L1%20%2B%20Lighter%20L2-Non--Custodial-3ddc97)

## What's Inside (`v3.2.0`)
- **Official TradingView Lightweight Charts v5 (`CandleChart`):** Powered directly by real Hyperliquid L1 candles (`150` bars, `1m / 5m / 15m / 1h`) with **2-second live candle ticking**, real TradingView `TP / SL / Entry` price lines, touch zoom/pan, and a 1-tap `TV Pro` full-indicator switch!
- **Exact On-Chain Hyperliquid Fill Accounting:** Parses actual L1 IOC `avgPx`/`totalSz` on entry, auto-cancels leftover reduce-only SL/TP triggers on manual close, reconciles exchange-triggered SL/TP fills via `userFillsByTime`, displays sub-cent precision (`+$0.031` gross + exact L1 fees + net PnL), and includes a verified **`HL Fills`** table tab!
- **Desktop + Smartphone WalletConnect v2 & Persistent Sessions:** EIP-6963 auto-discovery (MetaMask, Rabby, Phantom, Coinbase), WalletConnect v2 QR/mobile modal (`@walletconnect/ethereum-provider`), smartphone deep links, and silent session restoration across page refreshes!
- **Hyperliquid Unified Account + Spot/Perps Support:** Reads both `clearinghouseState` and `spotClearinghouseState` + `userAbstraction` (`unifiedAccount`) with exact portfolio matching, on-chain `extraAgents` verification, and 1-tap `Spot → Perps` transfer (`usdClassTransfer`).
- **Interactive Trading Tables (`Wall Matrix` · `My Snaps` · `HL Fills` · `Global Leaderboard & Tape`):** All 8 perps side-by-side with 1-click card loading, DB-persisted user snap history with 1-tap X sharing, verified Hyperliquid L1 fills, and real-time trader rankings.
- **SQLite WAL User Management & Product Engine (`db.mjs`):** Persistent user profiles, editable handles, seamless guest-to-wallet account merge, referral tracking, XP/streaks/play balance persistence, and shareable public snap receipt permalinks (`https://snapperp.tech/?snap=SP-...`).
- **Neo-Cute Sticker Swipe Deck (`Cards`):** Drag right to **Snap**, drag left to **Skip**! Powered by `motion/react`, reactive Ted mascot moods, Web Audio pops/chimes, and `canvas-confetti` bursts.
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
