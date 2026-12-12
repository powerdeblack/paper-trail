# Paper Trail

[![Daily check](https://github.com/powerdeblack/paper-trail/actions/workflows/debug.yml/badge.svg)](https://github.com/powerdeblack/paper-trail/actions/workflows/debug.yml)

**A detective's notebook for Solana wallets and tokens, on your phone.**

Your wallet app shows what your memecoins are "worth". Paper Trail shows what you would actually get if you sold, how much you really made or lost on each token, where the money went after you sold, and a proof image of it you can post. It also opens any Solana token as a case: who created it, who is selling to you, and whether the volume is real. Market data comes from the CoinGecko API; sign-in and selling go through your phone's wallet (Mobile Wallet Adapter).

Built for the **Long Tail hackathon (CoinGecko API × Superteam), Seeker Mobile Apps track**. Started from the official Solana Mobile template on 4 Dec 2026; everything in this repo was built during the hackathon.

**[⬇ Download the APK](https://github.com/powerdeblack/paper-trail/releases/latest)** · Android 7+ · Seeker, Android phones and x86_64 emulators · [Video demo](#demo)

| Wallet | Token by token | Proof image | Case board |
|---|---|---|---|
| ![Wallet](docs/screenshots/wallet.png) | ![Operations](docs/screenshots/operations.png) | ![Proof](docs/screenshots/proof.png) | ![Case board](docs/screenshots/token.png) |

## Try it (judges)

1. Install the APK from [Releases](https://github.com/powerdeblack/paper-trail/releases/latest) (allow installs from your browser). Android may say it could not verify the developer, which it does for any APK installed outside Google Play: tap **Install anyway**. If v1.0.0 is installed, uninstall it first: v1.0.1 is signed with a new key.
2. On an emulator or a phone without a wallet, install Solana Mobile's [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/tree/main/android/fakewallet) first. On a Seeker the built-in wallet works; so do Phantom and Solflare.
3. Open Paper Trail and tap **Open your wallet's dossier** (or **Profile → Connect and sign**). The wallet asks you to connect, then to sign a Sign In With Solana message: no transaction, no fee, no funds move. Turn off battery saver first: Android cuts the link between the app and the wallet while it is on.
4. No funds needed to look around: the home screen starts with a sample dossier of three real mainnet wallets. Tap a wallet, then **See it token by token** for the money flow and the proof image. The **Market** tab searches any Solana token by name, `$TICKER`, contract address or a pasted pump.fun / Solscan link.

Mainnet. Sign-in costs nothing.

## What it does

- **Exit value, not screen value.** A wallet full of memecoins can show $10k and be worth $900 if you actually sell. Paper Trail counts each token only as far as its pool liquidity allows, and says what is stuck.
- **Did I make or lose money?** One big number per wallet and per token: what went in, what came out, what is still held.
- **Where the money went.** Token by token: when you bought, when you sold, what you swapped into next and what happened to it after, each step linked to its transaction on Solscan.
- **Proof image.** One tap turns a token's result into a 4:5 image for X or WhatsApp (plus a text version that links the transaction on Solscan), credited to CoinGecko data.
- **A token is a case.** Numbered evidence with points and an attention level: the creator took out more than they put in, launch buyers already gone, a few hands doing most of the selling, volume far beyond the token's size, mint or freeze still on. It guides an investigation; it never accuses.
- **Follow the money.** Who bought and who sold over 3, 7, 16 or 30 days, the top holders, the launch block (pump.fun), and any wallet followed almost live.
- **Stablecoins read as dollars.** Distance from $1 now and over 90 days, issued vs. redeemed, who can freeze, and how it compares with the other Solana stablecoins.
- **Scam guards.** A token named "USDC" that is not the real USDC is shown with its address and flagged in search; a token address pasted where a wallet goes is caught.
- **Radar.** A scheduled worker reads Solana's newest and trending pools every 5 minutes and ranks hot clues: liquidity in or out, new pools already moving money, sellers lining up, spikes, recycled volume. Copycat tokens that share a name are told apart by address.

<details>
<summary>Everything else</summary>

- **Token anatomy.** Mint and freeze authority, honeypot flag, holder split (top 10 / 11–20 / 21–40 / rest), circulating share, supply cap and issuance pace (supply 30 and 90 days ago), GeckoTerminal trust score. Missing data is shown as not reported, never guessed.
- **Leverage, read carefully.** Open interest on Binance Futures and Hyperliquid ÷ market cap, and the funding rate read only as a direction. A risk gauge, never a signal.
- **Account types.** Each wallet's owner program tells a person apart from a pool, a pump.fun curve, a stake account, a lock or a multisig.
- **Wallet book.** A per-wallet history kept on the phone that grows on every visit, including swaps into fake tokens.
- **Creator watch.** Starred tokens are checked for creator moves every time you open the app.
- **Community.** Signed-in investigators tag tokens and wallets from a fixed list (no free text, one wallet one vote, only counts are public). Seeker Genesis Token holders get a badge and more weight.
- **Price chart.** Candles from 1 minute to 1 day, price or market cap, EMA, VWAP, Bollinger, Ichimoku, Fibonacci, RSI, MACD, and long/short and LP simulators.
- **Sell in parts.** Sell a stuck token in pieces through Jupiter, each piece signed in your wallet.
- **Converter and news.** Any token to BRL, USD, EUR and more; CoinGecko news.
- **Your wallet is your account.** Profile (name, photo, dossier, followed wallets, notes, language) syncs to any phone where you sign in with the same wallet. English, Portuguese and Spanish.

</details>

Each section's footnote says which numbers are **CoinGecko data** and which are **calculated by Paper Trail**.

## How CoinGecko API is used

The app never holds the API key. It calls a small Cloudflare Worker (`proxy/`) that keeps the key as a secret, forwards only the endpoints below with validated parameters, rate-limits per IP and globally, and caches at the edge.

| Feature | CoinGecko endpoint |
|---|---|
| Wallet value, exit value | `/onchain/wallets/{wallet}/balances` |
| Made or lost per token, the trail | `/onchain/wallets/{wallet}/pnl` |
| Where the money went, live follow | `/onchain/networks/solana/wallets/{wallet}/trades` |
| Token symbols in feeds, turnover | `/onchain/networks/solana/tokens/multi/{addresses}` |
| Creator, launchpad (pump.fun), holder count | `/onchain/networks/solana/tokens/{token}/info` |
| Top holders | `/onchain/networks/solana/tokens/{token}/top_holders` |
| Pools, liquidity, pool age | `/onchain/networks/solana/tokens/{token}/pools` |
| Who bought / who sold, launch block | `/onchain/networks/solana/tokens/{token}/trades`, `/onchain/networks/solana/pools/{pool}/trades` |
| Price chart, 1 minute to 1 day | `/onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour\|day}?token={token}` |
| Token history, rank, 24 h range | `/coins/{id}` |
| Issuance pace, stablecoin peg over 90 days | `/coins/{id}/market_chart` |
| Solana stablecoins side by side | `/coins/markets` |
| Leverage (open interest, funding) | `/derivatives`, `/derivatives/exchanges/{binance_futures\|hyperliquid}` |
| Search, prices of coins from other networks | `/search`, `/simple/price` |
| News | `/news` |
| Radar | `/onchain/networks/solana/new_pools`, `/onchain/networks/solana/trending_pools`, `/onchain/networks/solana/pools` |

CoinGecko is attributed on every screen and in every shared image ("Data provided by CoinGecko", linking to coingecko.com). Labels, evidence points, exit value and results are Paper Trail's own calculations and are marked as such.

## How Solana Mobile is used

- **Mobile Wallet Adapter: connect and sign.** `authorize`, then `sign_messages` with the Sign In With Solana text, the route the MWA spec gives for wallets that don't answer `sign_in_payload` (Phantom on Android may leave that request unanswered). The signature reuses the authorization the wallet just gave, so it opens straight to the message. The Worker issues a single-use nonce, checks the domain, the nonce and its age, verifies the Ed25519 signature against the address, and only then opens a session. The session stays in the Android Keystore, so the app opens signed in; signing out also drops the wallet's stored authorization.
- **Transactions.** "Sell in parts" builds a Jupiter swap for the exact token and amount, checks the quote (token, amount, output SOL, slippage ≤ 3%) and that the fee payer is the connected wallet, then the wallet signs and sends it (`signAndSendTransaction`).
- **Seeker Genesis Token.** After sign-in, the app checks the wallet for a Seeker Genesis Token with Solana Mobile's `@solana-mobile/skr-genesis-token` (on-chain group membership, read from the phone) and shows a "Seeker investigator" badge with its number. The server checks it again before giving that wallet's community tags more weight.
- **On-chain data.** Wallets, tokens, pools, trades and holders through CoinGecko's on-chain API; account owner programs and first entries read from a Solana RPC; every step links to its transaction.
- **Phone-native.** The Android share sheet sends proof images straight to X or WhatsApp, charts save to the gallery, and the session token lives in the Android Keystore.
- **Template.** Scaffolded with `npx solana-mobile@latest create` (Expo + React Native + `@solana/kit` + `@wallet-ui/react-native-kit`).

## Build it yourself

```bash
# 1. Proxy (Cloudflare Worker): holds the CoinGecko key
cd proxy
npm install
cp .dev.vars.example .dev.vars              # your COINGECKO_API_KEY for local dev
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

## Quality checks

[`scripts/debug/run.sh`](scripts/debug/run.sh) runs on every push and every day ([workflow](.github/workflows/debug.yml)): type check, React hooks rules, every string translated, the live proxy routes, and a web build of the screens that opens 11 routes in English, Portuguese and Spanish and fails on any error, `undefined`/`NaN` or empty screen.

## Project layout

```
app/            Android app (Expo, React Native, Solana Kit, Mobile Wallet Adapter)
  src/app/        screens (expo-router)
  src/components/ UI pieces
  src/lib/        data layer, analysis, wallet, translations
proxy/          Cloudflare Worker: CoinGecko proxy, wallet sign-in, profiles, radar
scripts/        APK build, translation tools, daily checks
sim/            usage simulation against the live proxy
docs/           screenshots
SECURITY.md     threat model and controls
LICENSE         all rights reserved
```

## Troubleshooting

**The wallet opens and comes back without asking you to sign** (Phantom shows its home screen, or the app says "Local association cancelled by user"). Turn off Android battery saver and try again. With battery saver on, Android cuts the local connection between a dApp and the wallet while the app is in the background, so the signing request never arrives. Solflare says this out loud and refuses to sign; Phantom fails silently. Tested on Android with Phantom and Solflare: with battery saver off, connect and sign work every time.

## Security

See [SECURITY.md](SECURITY.md). In short: the API key lives only on the server; the proxy forwards only the app's endpoints with validated parameters; sign-in is a signed message with a single-use nonce, never a transaction; the session token lives in the Android Keystore; profiles are rebuilt field by field before storage; external links open only to known sites over https.

## Demo

[![Paper Trail demo video](https://img.youtube.com/vi/SmXaYiajOn4/hqdefault.jpg)](https://youtu.be/SmXaYiajOn4)

**[Watch the demo on YouTube](https://youtu.be/SmXaYiajOn4)** (2 min 22 s): the problem, the seven features, and sign-in with a Solana Mobile wallet.

---

## License

All rights reserved: the code is public to read and review, not to reuse (see [LICENSE](LICENSE)). The app is free to install and use. Data provided by [CoinGecko](https://www.coingecko.com). Not investment advice.
