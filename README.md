# SnapPerp — The Duolingo for Perp Scalping

> **Cute, chill, spatial frosted-glass Web3 perp scalper powered by live 3-DEX orderbook walls (Binance + Hyperliquid + Lighter), 1-tap non-custodial Hyperliquid L1 bracket execution, Builder Code monetization, and shareable PnL receipt cards.**

![License](https://img.shields.io/badge/license-MIT-096852)
![Stack](https://img.shields.io/badge/React%2018-TypeScript%20%7C%20Tailwind%20%7C%20shadcn%20%7C%20GSAP-261e1b)
![DEX](https://img.shields.io/badge/Hyperliquid%20L1-Builder%20Codes%20%2B%20Referrals-096852)

## Why SnapPerp?
Traditional perp DEX interfaces look like intimidating 1998 Bloomberg cockpits — and retail scalpers constantly blow up by mixing small take-profits with wide stops.

**SnapPerp turns orderbook microstructure into cute, chill 1-tap opportunity cards:**
- **Live 3-DEX Wall Engine:** Aggregates live bid/ask walls and 5m taker flow across **Binance Futures**, **Hyperliquid L2**, and **Lighter L2** every 6 seconds.
- **Strict 2.05R True-Scalp Geometry:** Pick a simple risk chip (`$1` · `$2` · `$5` · `$10` max loss) — SnapPerp auto-computes exact `szDecimals`-rounded size, tight scalp SL, and asymmetric `2.05R` TP.
- **Instant `$1,000` Paper-Scalp Onboarding:** Zero wallet needed to try! Live Hyperliquid prices tick every 6s with auto-SL, auto-TP, and automatic Breakeven+ ratchet, plus Duolingo-style Streaks (`🔥`), XP levels, and an **Anti-Tilt Shield** that automatically scales risk back to `$1` after any loss.
- **100% Real Non-Custodial Hyperliquid L1 Execution:** Connect MetaMask / Rabby / Phantom EVM (`viem` + `@nktkas/hyperliquid`) to fire atomic `normalTpsl` bracket orders (market entry + native exchange SL/TP) with **1-tap L1 Breakeven+ ratchet** and **1-tap Market Close**.
- **Built-In Monetization (Zero Custody Risk):**
  - Native **Hyperliquid Builder Codes (`approveBuilderFee`)** stream `1–5 bps` in on-chain USDC directly to your treasury wallet on every live scalp.
  - Native **Hyperliquid Referral Binding (`setReferrer`)** + personal viral referral URLs (`?ref=CODE`) baked into every **1-Tap Frosted-Glass PnL Receipt PNG** for X / Telegram sharing.

## Quick Start

```bash
git clone https://github.com/Satyam-10124/snapperp.git
cd snapperp
cp .env.example .env
npm install
npm run dev
```

### Configure Builder Code Revenue (`.env`)
```env
VITE_BUILDER_ADDRESS=0xYourPublicTreasuryWalletAddress
VITE_BUILDER_FEE_BPS=3
VITE_HL_REFERRAL_CODE=SNAPPERP
VITE_LIGHTER_REF_URL=https://app.lighter.xyz
VITE_APP_URL=https://snapperp.xyz
```
*(Only public wallet addresses belong in `.env` — **never** place private keys in frontend env vars!)*

### Production Build & Live Server (Includes Lighter L2 CORS Proxy)
```bash
npm run build
PORT=8790 npm run serve
```

## Project Structure (shadcn + Tailwind + TypeScript)
```text
snapperp/
├── components.json                  # shadcn CLI config (@/components/ui)
├── server.mjs                       # Production SPA server + /api/lighter-books proxy
├── src/
│   ├── components/ui/
│   │   └── glassy-dashboard.tsx     # Spatial frosted-glass UI + GSAP + 4-view dock
│   ├── lib/
│   │   ├── wall-scanner.ts          # Live Binance + Hyperliquid + Lighter 3-DEX wall engine
│   │   ├── hyperliquid.ts           # Real viem + @nktkas/hyperliquid L1 + Builder Codes
│   │   ├── paper-engine.ts          # Instant $1,000 paper scalper + Streaks/XP/Anti-Tilt
│   │   ├── receipt-card.ts          # 1080x1350 Canvas PnL Receipt PNG + X share
│   │   └── utils.ts                 # shadcn cn() utility
│   ├── App.tsx
│   └── main.tsx
```

## License
MIT
