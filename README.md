# SnapPerp — Cute 1-Tap Perp Scalper

> **Live at [snapperp.tech](https://snapperp.tech) — Neo-cute Web3 sticker perp scalper with swipeable 3-DEX order-book wall cards (Binance + Hyperliquid + Lighter), instant `$1,000` play-money practice, 1-tap non-custodial Hyperliquid L1 execution, `$0`-fee Lighter Relay deposits, and shareable PnL win receipts.**

![License](https://img.shields.io/badge/license-MIT-146b4c)
![Stack](https://img.shields.io/badge/React%2018-TypeScript%20%7C%20Tailwind%20%7C%20Motion%20%7C%20viem-16122b)
![DEX](https://img.shields.io/badge/Hyperliquid%20L1%20%2B%20Lighter%20L2-Non--Custodial-3ddc97)

## What's Inside (`v5.0.0`)
- **Scientific 5-Pillar Quant Engine (18 Multi-Class Assets):** Runs our institutional 5-Pillar quant stack across **10 Crypto Majors** (`BTC, ETH, SOL, HYPE, ZEC, XRP, SUI, AAVE, AVAX, DOGE`), **2 Metals** (`XAU` Gold, `XAG` Silver), and **6 US Stocks** (`NVDA, TSLA, PLTR, COIN, MSTR, AAPL`):
  1. **Pillar 1 — Macro & Session Regime:** Live Fear & Greed Index + Golden Window vs US Shield session detector.
  2. **Pillar 2 — Dual Prediction Markets:** Kalshi CFTC v2 BTC brackets + Polymarket live probability consensus.
  3. **Pillar 3 — 5-Venue Mega-Walls:** Binance + Hyperliquid + Lighter + Bybit + Coinbase US Spot orderbook wall confluence.
  4. **Pillar 4 — Real-Time 15m Aggressive Taker CVD:** Live Binance Futures `aggTrades` market buy vs market sell imbalance + RWA orderbooks.
  5. **Pillar 5 — Funding Crowding + 1h RSI + 15m ATR Structural Sizing & Blockers:** Mathematical volatility-scaled stops (`1.15× ATR15`), `2.25R` asymmetric targets, and anti-trap regime blockers (`BTC Crash Knife` & `Neg Funding Squeeze`).
- **Privy 1-Tap Smartphone Login (`@privy-io/react-auth`):** Instant mobile login via **Email OTP, Google, Telegram, or Wallet** with automatic non-custodial embedded wallets — PLUS EIP-6963 browser wallet auto-discovery & WalletConnect v2 QR!
- **Lighter L2 0.00%-Fee Execution + Hyperliquid L1:** Trade Crypto, Gold (`XAU`), Silver (`XAG`), and US Stocks (`NVDA`, `TSLA`, `PLTR`, `COIN`, `MSTR`, `AAPL`) at **0.00% maker & 0.00% taker fees** on Lighter L2 OR Crypto on **Hyperliquid L1 Unified Account**!
- **100% Isolated Practice Arena vs Real Money Desk:** Distinct Lilac Practice Arena vs Mint-Emerald Real Money Desk with completely separate SQLite datasets (`paperStats` vs `liveStats`, mode-isolated snaps, receipts, and leaderboards).
- **Official TradingView Lightweight Charts v5 (`CandleChart`):** Live 150-bar Hyperliquid + HIP-3 `xyz:*` candles (`1m/5m/15m/1h`), 2-second live ticking, real TradingView `TP/SL/Entry` price lines, and 1-tap `TV Pro` toggle!
- **Live 3-DEX Order-Book Tug-of-War:** Server-side `/api/walls` aggregates real-time bid/ask walls and 5m taker flow across **Binance Futures**, **Hyperliquid L2**, and **Lighter L2** across 8 liquid perps (`BTC`, `ETH`, `SOL`, `HYPE`, `ZEC`, `SUI`, `AAVE`, `AVAX`).
- **Ted's Guarding Room (`Live`):** Live ticking PnL with a **3-Rung Profit Ratchet Ladder** (`Cut risk` → `Lock BE+` → `Trail profit`) and 1-tap `Lock BE+` / `Close Now` on both Practice and real Hyperliquid L1 positions.
- **Viral Win Receipt Studio (`Wins`):** Dark-ink showcase with `3×` retina PNG export (`html-to-image`), native share, and 1-tap posting to **X**, **Telegram**, and **Farcaster** with personal referral links (`/?ref=CODE`).
- **Non-Custodial Wallet & Funding Hub (`Wallet`):**
  - Instant **$1,000 Practice Mode** + Daily 3-Win Challenge + XP Levels (`Paper Cub → HyperWhale`).
  - **1-Tap Zero-Popup Session Agent** (`approveAgent` — trading-only ephemeral key stored strictly in browser `sessionStorage`, can never withdraw) + native **Hyperliquid Builder Codes** (`3 bps`) & **Referral Binding**.
  - Built-in non-custodial **Deposit & Withdraw**: Base/Arbitrum USDC → **Lighter L2** (`$0` deposit fee, `~$0.02` Relay) or **Hyperliquid Perps**, plus direct `withdraw3` back to Arbitrum.

## What's new in v5.3: trust layer + play layer

**Trust (server-side, nothing is taken from the browser on faith)**
- Wallet sign-in: one free signature (nonce message) proves the wallet; the server issues a 30-day HMAC session token. Every write derives the user from that token, never from `userId` in the body.
- PnL is computed by the server: practice closes at the server mid (TP/SL honoured within 0.2%), Hyperliquid closes from your own `userFillsByTime`, Lighter closes from the account's realized PnL for that market. Receipts carry `verified`.
- Owner-only closes and stop moves, server-generated snap ids, price/side validation, max 3 open practice snaps.
- Real-money leaderboard counts verified trades only and ranks by average R (min 5 closed), not raw PnL.
- Public endpoints mask user ids; per-IP rate limits (auth, writes, Lighter relay); the Lighter signer process gets a minimal env with no server secrets; upstream outages return 503 "nothing changed".

**Signals**
- Grades instead of fake percentages: `A+`, `B`, `WAIT` (no trade), `BLOCKED`. Real money only on A+/B.
- Fear & Greed now feeds the score (small, contrarian, crypto only). Kalshi/Polymarket are shown as context, not scored.
- US session window uses New York time (DST-aware) instead of a fixed IST offset.

**Play**
- Day/night themes (follows Telegram/OS until you pick), TradingView chart re-skins live.
- Ted: level outfits (beanie → headset → shades → crown), tap-for-tip speech bubble.
- Honey-jar daily goal + quests, level chip with XP bar, level-up celebration, sticker book (12 achievements from your own trades), first-run onboarding, anti-tilt breather, 3 practice wins to unlock real money (skipped if you already trade real money).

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
