# Security

Paper Trail is a read-mostly app. It never holds private keys and never asks for a seed phrase. The only user data on the server is an optional profile linked to a wallet, readable only by whoever signs with that wallet. This page lists what could go wrong and what stops it.

## Threat model and controls

| Area | Risk | Control |
|---|---|---|
| CoinGecko API key | Key leaks from the APK or the repo and gets abused | The key exists only as the Cloudflare secret `COINGECKO_API_KEY`. The APK and the repo contain only the proxy URL. `.env` is git-ignored; `app/.env.example` has no secrets. |
| Proxy (Cloudflare Worker) | Used as a free, open CoinGecko Pro proxy | Only the exact endpoints the app uses are forwarded. Every path segment is validated (network is `solana` or `ronin`, addresses must be base58 or `0x`+40 hex). Only known query parameters are kept and the query string is rebuilt. Anything else returns 400/403. |
| Proxy | Quota exhaustion / DoS | Per-IP rate limit (120 req/min) and a global ceiling (900 req/min) using Workers Rate Limiting. Responses are cached at the edge (20 s to 10 min). |
| Proxy | Data leaks through errors or headers | Upstream errors are not passed through. No request headers or cookies are forwarded. `x-content-type-options: nosniff`, `referrer-policy: no-referrer`. CORS is only allowed for `localhost` (web preview); the Android app sends no Origin. |
| Wallet sign-in | Signing something harmful | Sign-in goes through Mobile Wallet Adapter: `authorize`, then `sign_messages` with the Sign In With Solana text. The wallet shows the app name, icon and domain and signs a plain-text message. It is not a transaction and cannot move funds. |
| Cloud profile | Someone else reads or overwrites my profile | The server issues a nonce (32 hex: random, issue time and an HMAC of both, valid 5 minutes). It checks the domain line, the address line, the nonce and its age, verifies the Ed25519 signature against the wallet address and then burns the nonce before issuing a session. A nonce works for one signature only: the exact same signed message may be resent within 2 minutes (phones often lose the first answer when the wallet hands control back), anything else with a used nonce is refused (HMAC-signed, 30 days, bound to that address). Every profile read, write and delete needs that session; the profile key is the address from the session, never from the request. |
| Cloud profile | Stored junk or abuse of storage | The profile is rebuilt field by field before storage: name ≤ 40 chars without control characters, language from a fixed list, up to 20 wallets and 20 followed wallets with validated addresses, boolean alerts only, photo only as a JPEG/PNG/WebP data URI ≤ 120 KB. Request bodies over 160 KB are refused. "Delete from cloud" removes the record. |
| Session on the device | Session token stolen from storage | The token is kept in `expo-secure-store` (Android Keystore), not in plain storage. Sign out deletes it. |
| Sell in parts (Jupiter) | Signing a different transaction than the one asked | Before the wallet sees it, the app checks that the Jupiter quote is for the exact token, amount and output (SOL), that slippage is ≤ 3%, and that the transaction's fee payer is the connected wallet. The wallet then shows its own simulation and the user signs. One part at a time. |
| Input / deep links | Path injection through a pasted address or a crafted `papertrail://` link | Addresses are validated before any URL is built; paths with `..` or `#` are refused. Search text is URL-encoded and limited to 64 characters on the server. |
| External links | Opening a malicious site | Links open only over `https` and only to `solscan.io`, `app.roninchain.com`, `jup.ag`, `www.coingecko.com` and `pump.fun`. Transaction and wallet ids are validated before a link is built. |
| Images | Loading content from unexpected sources | Token thumbnails load only from `https` URLs returned by CoinGecko. Profile photos come from the system photo picker and are shrunk to 256 px JPEG before they are saved. |
| Device storage | Sensitive data at rest | Plain storage holds only non-secret data (name, small photo, public wallet addresses, followed wallets, language); the session token lives in the Keystore. `android:allowBackup` is off. |
| Android permissions | Over-broad permissions | Camera, microphone, storage and overlay permissions are blocked. The photo picker needs no permission. |
| Dependencies | Known vulnerabilities | `npm audit --omit=dev` shows only moderate issues in build-time tooling (`@expo/fingerprint` → `minimatch`), none in code that ships in the app. |

## Radar robot

The radar runs on a Cloudflare cron every 5 minutes, server-side, with the same secret key. It reads only CoinGecko (new and trending Solana pools), stores the last ranking and the last liquidity per pool in KV, and exposes a read-only `GET /radar` behind the same rate limits. Token and pool addresses are validated before the app builds any link from them.

## Reporting

Open a private security advisory on this repository.
