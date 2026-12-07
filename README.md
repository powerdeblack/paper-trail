# Paper Trail

**A detective's notebook for Solana wallets and tokens, on your phone.**
Paper Trail shows what a wallet is really worth if you sell, follows the money in and out of a token, and runs a radar that ranks hot on-chain clues every 5 minutes. All market data comes from the CoinGecko API; wallet sign-in and selling go through your phone's wallet (Mobile Wallet Adapter).

Built for the **Long Tail hackathon (CoinGecko API × Superteam)**, Seeker Mobile track.

**[⬇ Download the APK](https://github.com/powerdeblack/paper-trail/releases/latest)** · Android 8+ · arm64 · [Video demo](#demo)

| Wallet | Case board | Turnover | Radar |
|---|---|---|---|
| ![Wallet](docs/screenshots/wallet.png) | ![Case board](docs/screenshots/token.png) | ![Turnover](docs/screenshots/turnover.png) | ![Radar](docs/screenshots/radar.png) |

## What it does

- **Exit value, not screen value.** A wallet full of memecoins can show $10k and be worth $900 if you actually sell. Paper Trail adds up each token only as far as its pool liquidity allows, and marks what is stuck.
- **The trail.** How much money went into a wallet, how much came back, what was realized, and every operation with dates (buy, sell, what's still held).
- **X-Ray of a token.** Pool age, liquidity, creator, holders, and pump.fun clues (bonding curve, graduation, creator selling right after graduating, wallets buying in the launch block).
- **Follow the money.** For any token: price and volume over **3, 7, 16 or 30 days**, who bought and who sold, the **top 10 wallets** and the **token's history** (birth, peak, bottom, rank, holders). For any wallet: follow it and see its trades almost live.
- **Case board.** Every token opens as a case: numbered evidence (creator took out far more than they put in, launch buyers already gone, a few hands doing most of the selling, turnover that looks recycled, a few wallets holding most of the supply), the points each adds, an attention level, and a "next step" that opens the wallets behind it. It is a guide for investigating, not an accusation.
- **Each token read on its own numbers.** Turnover is 24 h volume ÷ the token's own value, next to who did it (distinct wallets, trades per wallet, and the average wallet's share of the whole token) and the token's own previous days. A token that traded 100× its value with each wallet moving 5% of it reads as out-of-proportion volume. Buy/sell pressure is measured against pool liquidity and labelled with the hours it actually covers.
- **Token anatomy.** Who controls the token (can the creator mint more? can anyone freeze your wallet? honeypot flag), how it is split (top 10 / 11–20 / 21–40 / everyone else), how much of the supply already circulates, the supply cap (fixed, uncapped or still mintable) and the issuance pace (circulating supply 30 and 90 days ago from `/coins/{id}/market_chart`: market cap ÷ price), and the GeckoTerminal trust score with its parts. The case board splits the top 10 into pools, vaults/locks, exchanges, the creator and regular wallets, and lists the top sellers by rank. Missing data (unlock schedules, team allocations) is shown as not reported, never guessed. Mint, freeze, honeypot and low circulation feed the case board.
- **Leverage, read carefully.** For tokens with perpetual futures, open interest on Binance Futures and Hyperliquid (from CoinGecko's derivatives data) is divided by the token's market cap, and the funding rate is read only as a direction (who is paying: longs in euphoria, or shorts at risk of a squeeze). Open interest above 20% of market cap goes on the case board as liquidation-cascade risk. It is framed as a risk gauge for degens, never as a buy or sell signal.
- **Community.** Signed-in investigators tag tokens (confirmed scam, fake volume, creator vanished, real community, active project) and wallets (creator who dumps, scammer, volume bot, early flipper, whale) from a fixed list: no free text, one wallet one vote, only counts are public, erased with the profile. Tokens get a community score (0–100, positive vs negative tags, shown from 3 votes) and show how many investigators are watching (starred), and every signed-in wallet gets an investigator number.
- **Share on X.** The case board becomes a post that fits 280 characters, credits @coingecko_api and links to the token on GeckoTerminal.
- **Wallet trail without double counting.** Bought, sold and what the wallet still holds are shown apart: a swap is one sale and one buy of the same money, never summed.
- **Investigate wallets.** Open the wallets behind any clue: what each bought and sold in the token, its behavior pattern (sniper, in-and-out, holder, nonstop trader), the whole wallet's PnL, and its account type (ordinary wallet, liquidity pool, launch curve, staking, lock, multisig, exchange) read from its owner program on Solana.
- **Investigation notebook.** Tag any wallet with your own name and note, and star tokens to keep the case; both sync with your profile.
- **Radar.** A scheduled worker reads Solana's newest and trending pools on CoinGecko every 5 minutes, compares each pool with its previous read, and ranks hot clues: liquidity flowing in or being pulled, a brand-new pool already moving money, sellers lining up in a drop, a spike with many buyers, volume far beyond the pool's size.
- **Sell in parts.** Sell a stuck token in smaller pieces through Jupiter, each piece signed in your wallet.
- **Your wallet is your account.** Sign in with Solana (one wallet screen: connect + sign). Your profile (name, photo, dossier of wallets, followed wallets, language) syncs to any phone where you sign in with the same wallet. English, Portuguese and Spanish.

Every number on screen is marked: **✓ CoinGecko data** or **≈ calculated by Paper Trail**.

## How CoinGecko API is used

The app never holds the API key. It calls a small Cloudflare Worker (`proxy/`) that keeps the key as a secret, allows only the exact endpoints below, validates every parameter, rate-limits per IP and globally, and caches at the edge.

| Feature | CoinGecko endpoint |
|---|---|
| Wallet balances and value | `/onchain/wallets/{wallet}/balances?networks=solana` |
| Realized / unrealized PnL per token, the trail and operations | `/onchain/wallets/{wallet}/pnl?networks=solana\|ronin` |
| Wallet trades (live follow, operations) | `/onchain/networks/{network}/wallets/{wallet}/trades` |
| Token symbols in feeds | `/onchain/networks/{network}/tokens/multi/{addresses}` |
| Token X-Ray: creator, launchpad (pump.fun) details, holders count | `/onchain/networks/solana/tokens/{token}/info` |
| Top 10 wallets of a token | `/onchain/networks/solana/tokens/{token}/top_holders` |
| Pools, liquidity, pool age | `/onchain/networks/solana/tokens/{token}/pools` |
| Who bought / who sold, launch block | `/onchain/networks/solana/tokens/{token}/trades`, `/onchain/networks/{network}/pools/{pool}/trades` |
| 3 / 7 / 16 / 30-day price and volume (15-minute or hourly candles for brand-new pools) | `/onchain/networks/solana/pools/{pool}/ohlcv/day\|hour\|minute` |
| Turnover vs. market cap, traders in 24 h | `/onchain/networks/solana/tokens/multi/{token}` + pool `transactions.h24` |
| Token history (peak, bottom, rank, categories) | `/coins/{id}` |
| Supply 30 / 90 days ago (issuance pace) | `/coins/{id}/market_chart` |
| Leverage: open interest and funding per venue | `/derivatives/exchanges/{binance_futures\|hyperliquid}?include_tickers=unexpired` |
| Search (and BTC/ETH price with their Solana versions) | `/search`, `/simple/price` |
| Radar | `/onchain/networks/solana/new_pools`, `/onchain/networks/solana/trending_pools`, `/onchain/networks/solana/pools?sort=h24_volume_usd_desc` |

Data is attributed on every screen ("Data provided by CoinGecko", linking to coingecko.com). Labels, patterns, heat scores, exit value and stuck value are Paper Trail's own calculations and are marked as such.

## How Solana is used

- **Mobile Wallet Adapter.** Sign In With Solana (`authorize` with `sign_in_payload`): the wallet connects and signs in one screen. The Worker issues a single-use nonce, checks the domain, the nonce and its age, verifies the Ed25519 signature against the wallet address, and only then opens a session. Nothing is a transaction; it costs nothing.
- **Transactions.** "Sell in parts" builds a Jupiter swap for the exact token and amount, checks the quote (token, amount, output SOL, slippage ≤ 3%) and that the fee payer is the connected wallet, then the wallet signs and sends it (`signAndSendTransactions`).
- **On-chain data.** Solana wallets, tokens, pools, trades and holders through CoinGecko's on-chain API; pump.fun bonding-curve and PumpSwap data for launch clues.
- **Account types.** The owner program of each address (`getMultipleAccounts` on a public Solana RPC) tells a person's wallet apart from a Raydium/Orca/Meteora/PumpSwap pool, a pump.fun curve, a stake account, a Streamflow or Jupiter lock, or a Squads multisig.
- **Seeker Genesis Token.** After signing in, the app checks the signed-in wallet for a Seeker Genesis Token with Solana Mobile's `@solana-mobile/skr-genesis-token` (on-chain group membership, read from the phone on a public RPC) and shows a "Seeker investigator" badge with the token's number on the profile.
- **Seeker.** Built from the Solana Mobile template (`npx solana-mobile@latest create`), Expo + React Native + `@solana/kit` + `@wallet-ui/react-native-kit`.

## Install

**Judges / users:** download the APK from [Releases](https://github.com/powerdeblack/paper-trail/releases/latest), allow installs from your browser, open it, and tap **Profile → Connect and sign** (Phantom, Solflare or the Seeker wallet). Mainnet; signing in costs nothing.

**Build it yourself**

```bash
# 1. Proxy (Cloudflare Worker): holds the CoinGecko key
cd proxy
npm install
cp .dev.vars.example .dev.vars              # put your COINGECKO_API_KEY here for local dev
npx wrangler kv namespace create PROFILES   # put the id in wrangler.toml
npx wrangler secret put COINGECKO_API_KEY
openssl rand -base64 48 | npx wrangler secret put SESSION_KEY
npx wrangler deploy

# 2. App
cd ../app
npm install
cp .env.example .env                        # EXPO_PUBLIC_PROXY_URL=https://<your-worker>.workers.dev
npx expo run:android                        # or: bash ../scripts/build-apk.sh for a release APK
```

Environment files: [`env.example`](env.example) (overview), [`app/.env.example`](app/.env.example), [`proxy/.dev.vars.example`](proxy/.dev.vars.example). No secret is committed.

## Project layout

```
app/         Android app (Expo, React Native, Solana Kit, Mobile Wallet Adapter)
proxy/       Cloudflare Worker: CoinGecko proxy, wallet sign-in, profiles, radar
scripts/     APK build and translation tools
SECURITY.md  threat model and controls
```

## Security

See [SECURITY.md](SECURITY.md). In short: the API key lives only on the server; the proxy forwards only the app's endpoints with validated parameters; sign-in is a signed message with a single-use nonce, never a transaction; the session token lives in the Android Keystore; profiles are rebuilt field by field before storage; external links open only to known sites over https.

## Demo

Video (≤ 3 min): _link coming soon_

---

Data provided by [CoinGecko](https://www.coingecko.com). Not investment advice.
