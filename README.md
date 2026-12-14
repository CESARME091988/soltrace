<div align="center">

# SolTrace

**Free Solana wallet investigation. Trace the money, price every transfer, see what actually left.**

[![Live app](https://img.shields.io/badge/live-sol--trace.app-14F195?style=for-the-badge&logo=solana&logoColor=white)](https://sol-trace.app)
[![CoinGecko Long Tail Hackathon](https://img.shields.io/badge/CoinGecko-Long%20Tail%20Hackathon-8DC63F?style=for-the-badge)](https://superteam.fun/earn/hackathon/long-tail)
[![Track](https://img.shields.io/badge/track-Analytics-7C3AED?style=for-the-badge)](https://superteam.fun/earn/hackathon/long-tail)
[![No wallet connect](https://img.shields.io/badge/wallet%20connect-none-0EA5E9?style=for-the-badge)](https://sol-trace.app)
[![X](https://img.shields.io/badge/X-@SOLTRACEHQ-000000?style=for-the-badge&logo=x&logoColor=white)](https://x.com/SOLTRACEHQ)
[![Telegram](https://img.shields.io/badge/Telegram-SOLTRACEHQ-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/SOLTRACEHQ)

### [Open the live app: sol-trace.app](https://sol-trace.app)

Demo video: YouTube link coming soon

<img src="docs/screenshots/actually-exited-card.png" alt="SolTrace Value Moved share card: Actually exited $6,017,076 via bridges" width="860">

</div>

---

## What is SolTrace?

SolTrace is a free Solana wallet investigation tool. Paste a wallet address and trace where funds went. There is no wallet connect and no payment. It covers:

- **Case files and investigations**: keep notes, pin wallets and build a case around a trace.
- **Money flow maps**: see sources, the subject wallet, intermediate hops and final destinations.
- **Wallet tracing**: follow transfers hop by hop and see the programs and counterparties a wallet interacts with.

Investigations are private to the person who runs them.

## New for the hackathon: Value Moved

A trace tells you *which* wallets were involved. **Value Moved** tells you *how much value moved, where and when*. Every traced transfer is priced in USD at its historical time using the **CoinGecko API**, with the price source and a confidence level shown per row. Rows with no price data are marked **unpriced** and are never guessed.

### Features

- **Historical USD pricing for every transfer**: SOL and SPL tokens, priced at the time each transfer happened.
- **Price source and confidence per row**: **exact**, **nearest** (closest data point, with the gap shown) or **unpriced**.
- **"Actually exited" headline**: bridges + CEX + net counterparties, where counterparties are netted as sent minus returned.
- **Flash-loan churn detection**: funds that cycle through a wallet inside a single transaction are netted per transaction. Their legs are tagged and excluded from the exit totals.
- **Hide churn toggle**: one switch that updates the Money Flow map, Top paths and the Sankey.
- **Top paths with durations**: the biggest value routes to a final destination, and how long each took.
- **Value over time**: log or linear scale.
- **Sankey with token-mix donut cards**: where the value went, and which tokens made it up.
- **Priced token table** with confidence badges.
- **Replay** of the flow as it happened.
- **CSV export** of every row, including unpriced ones.
- **Shareable card** summarising the headline numbers.

## How it uses CoinGecko

All CoinGecko calls run server-side with the CoinGecko **Demo API** (`x-cg-demo-api-key` header). The key never reaches the browser, a URL, a log, an export or the CSV.

Pricing pipeline for each transfer:

1. **Cache lookup** by token and UTC hour.
2. **Coin history by contract**: `/coins/solana/contract/{mint}/market_chart/range` for SPL tokens, and `/coins/solana/market_chart/range` for SOL. One ranged call per token covers all of its transfers, and every returned point is cached.
3. **Pool candle fallback** for tokens with no coin history: `/onchain/networks/solana/tokens/{mint}/pools` to find the top pool, then `/onchain/networks/solana/pools/{pool}/ohlcv/hour` (GeckoTerminal pool candles) near the transfer time.
4. **Otherwise: unpriced.** SolTrace never guesses, never uses today's price for a past transfer, and never fills gaps wider than 6 hours.

**Confidence levels**

| Level | Meaning |
|---|---|
| **exact** | A data point within 1 hour of the transfer (same UTC day for daily data) |
| **nearest** | The closest data point, further away. The gap is shown in the row's note |
| **unpriced** | No data available. Nothing is estimated |

**Staying inside the Demo plan**

- Requests are **batched per token** (never one call per transfer) and results are **cached** per token and UTC hour.
- Calls are **throttled to 25 per minute** and capped by a **monthly call budget** (9,000), below the Demo limits of 100 calls/min and 10,000 calls/month.
- HTTP **429** responses are retried with back-off. If retries run out, the remaining rows are marked unpriced and the run still finishes.
- Coin history on the Demo plan goes back about **365 days**, and pool candles about 6 months. Older transfers are shown as unpriced.
- Poisoning-filtered, zero-value and spoof-token transfers are never priced or counted.

Price data by [CoinGecko](https://www.coingecko.com/). Prices are historical data points and may differ slightly from the exact execution price.

## How it uses Solana data

The trace itself (transfers, hops, token mints, timestamps and signatures) comes from public Solana on-chain data. SolTrace turns it into money flow maps, counterparties, bridge and exchange labels, and the totals above.

**Privacy by design:** only public token mint addresses and time ranges are sent to CoinGecko. Wallet addresses, notes, labels and case data are never sent.

## Case study: the Hylo exploit wallet

Public on-chain data for the wallet associated with the publicly reported Hylo exploit. Gross flow through this wallet is large, but most of it is the same funds cycling.

| Metric | Result |
|---|---|
| **Actually exited** | **$6,017,076**, via bridges across 36 exits |
| CEX | $0 |
| Counterparties (net) | $0 |
| Flash-loan churn | 18 flash-loan transactions cycled about **$442M in 15 minutes**, with 106 legs excluded from the exit figures |
| Gross flow incl. churn | over **$1B** ($1,048,285,621) |
| Not traced further | About $1.5M across 85 counterparties. Disclosed, not counted |
| Coverage | 501 of 503 transfers priced |

Hylo's own report describes about **$5.2M** net bridged out, which sits in the same range as the **$6.0M** SolTrace counts as having exited.

**Value moved is not loss.** Raw gross flow, with churn included, would suggest a number far above what actually left the wallet. Separating churn from exits is the point of the "Actually exited" headline. **Value moved ≠ loss.**

## Screenshots

**Headline: Actually exited vs net value moved, with the churn banner**

<img src="docs/screenshots/value-moved-headline.png" alt="Value Moved headline: Actually exited $6,017,076, net value moved including churn, and the flash-loan churn banner" width="900">

**Flash-loan churn, tagged and excluded from the exit totals**

<img src="docs/screenshots/flash-loan-churn.png" alt="Churn banner: 18 flash-loan transactions, about $442M cycled in 15 minutes, 106 legs excluded, Hide churn toggle" width="900">

**Money Flow map and Top paths with Hide churn on**

<img src="docs/screenshots/money-flow-top-paths.png" alt="Money Flow map with Top paths, durations and replay, with churn hidden" width="760">

**Priced transfers: price, source and confidence on every row**

<img src="docs/screenshots/priced-transfers.png" alt="Priced transfers table with price, CoinGecko source and exact confidence badges" width="760">

## Tech and run locally

SolTrace is a web app. Pricing runs in server-side functions, so the CoinGecko key stays off the client.

```bash
# 1. Install dependencies
npm install

# 2. Add your CoinGecko Demo API key
cp .env.example .env
# edit .env and set COINGECKO_API_KEY

# 3. Start the dev server
npm run dev
```

Get a free Demo key at <https://www.coingecko.com/en/developers/dashboard>. Never commit a real key. The hosted app at [sol-trace.app](https://sol-trace.app) needs no setup.

| Variable | Purpose |
|---|---|
| `COINGECKO_API_KEY` | CoinGecko Demo API key, used server-side only |

## Roadmap

- Deeper cross-chain follow-up beyond Solana.
- Wider bridge coverage.
- Alerts when a watched trace moves again.
- More token-level analytics on top of CoinGecko price data.

## Links

| | |
|---|---|
| Live app | <https://sol-trace.app> |
| X | <https://x.com/SOLTRACEHQ> |
| Telegram | <https://t.me/SOLTRACEHQ> |
| $TRACE token mint | `786NxMF57sKBLj8GWgxXnFxftaMLwzgX2juW3hfoppYc` |
| DexTools | <https://www.dextools.io/app/solana/pair-explorer/4hN722cojwmgiFCfBjPH9BoN4tnTMbXe1HKH4EobTMjR> |

## Disclaimer

**Observation, not attribution.** SolTrace shows on-chain flows; it doesn't accuse anyone, and nothing here is financial advice.
