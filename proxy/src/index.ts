// Paper Trail proxy: keeps the CoinGecko API key on the server, so the APK ships without it.
// The app calls  https://<worker>/cg/<coingecko path>?<query>  and this forwards to
// https://pro-api.coingecko.com/api/v3/<path> with the key, caching responses at the edge.
//
// Hardening (so the key cannot be used as a free, open CoinGecko proxy):
// - only the exact endpoints the app uses are forwarded, with every path segment validated;
// - only known query parameters are kept, each validated, and the query is rebuilt;
// - per-IP rate limit (Workers Rate Limiting binding);
// - GET only, no request headers forwarded, no cookies, CORS only for local previews.

import { ICON_PNG_B64 } from './icon'
import { kinds, type KindsEnv } from './kinds'
import { runRadar, type Radar } from './radar'
import { challenge, clean, readBody, session, verify, type CloudProfile, type ProfileEnv } from './profile'
import { leverage } from './leverage'
import { category, narratives, refreshNarratives } from './categories'
import { sparks } from './spark'
import { entryOf } from './entry'
import { counts, eraseVotes, member, myVotes, syncWatch, vote } from './community'
import { seekerOf } from './seeker'
import { walletBook } from './book'

export interface Env extends ProfileEnv, KindsEnv {
  COINGECKO_API_KEY: string
  /** Optional shared token the app sends in x-app-token. */
  APP_TOKEN?: string
  /** Workers Rate Limiting binding (see wrangler.toml). */
  LIMITER?: { limit(o: { key: string }): Promise<{ success: boolean }> }
  LIMITER_ALL?: { limit(o: { key: string }): Promise<{ success: boolean }> }
}

const UPSTREAM = 'https://pro-api.coingecko.com/api/v3'

const SOL = '[1-9A-HJ-NP-Za-km-z]{32,44}'
const EVM = '0x[0-9a-fA-F]{40}'
const ADDR = `(?:${SOL}|${EVM})`
const NET = '(?:solana|ronin)'

type Rule = { re: RegExp; params: Record<string, RegExp>; ttl: number }
const CURSOR = /^[A-Za-z0-9_\-=+/.]{1,1000}$/
const RULES: Rule[] = [
  { re: /^\/search$/, params: { query: /^[^\u0000-\u001f]{1,64}$/ }, ttl: 300 },
  { re: /^\/simple\/price$/, params: { ids: /^[a-z0-9-]{1,60}$/, vs_currencies: /^usd(,(brl|eur|gbp|jpy|ars|mxn|cop|clp|pen|inr|cny|krw|try|ngn|cad|aud|chf|btc|eth|sol)){0,20}$/, include_market_cap: /^true$/, include_24hr_change: /^true$/ }, ttl: 60 },
  { re: new RegExp(`^/onchain/networks/${NET}/tokens/multi/${ADDR}(?:,${ADDR}){0,29}$`), params: {}, ttl: 600 },
  { re: new RegExp(`^/onchain/networks/${NET}/wallets/${ADDR}/trades$`), params: { cursor: CURSOR }, ttl: 20 },
  { re: new RegExp(`^/onchain/wallets/${ADDR}/(?:balances|pnl)$`), params: { networks: /^(?:solana|ronin)$/ }, ttl: 60 },
  { re: new RegExp(`^/onchain/networks/solana/tokens/${SOL}/(?:info|top_holders|pools|trades)$`), params: { holders: /^\d{1,3}$/, page: /^\d{1,2}$/, cursor: CURSOR }, ttl: 60 },
  { re: new RegExp(`^/onchain/networks/${NET}/pools/${ADDR}/trades$`), params: { cursor: CURSOR }, ttl: 60 },
  // Velas de minuto (scalper): cache curto para o gráfico andar junto com o mercado.
  { re: new RegExp(`^/onchain/networks/solana/pools/${SOL}/ohlcv/minute$`), params: { limit: /^\d{1,3}$/, currency: /^usd$/, aggregate: /^(?:1|5|15)$/, token: new RegExp(`^${SOL}$`) }, ttl: 30 },
  { re: new RegExp(`^/onchain/networks/solana/pools/${SOL}/ohlcv/(?:day|hour)$`), params: { limit: /^\d{1,3}$/, currency: /^usd$/, aggregate: /^(?:1|4|12|15)$/, token: new RegExp(`^${SOL}$`) }, ttl: 600 },
  { re: /^\/derivatives$/, params: { include_tickers: /^unexpired$/ }, ttl: 600 },
  { re: /^\/derivatives\/exchanges\/(?:hyperliquid|binance_futures|bybit)$/, params: { include_tickers: /^(?:all|unexpired)$/ }, ttl: 900 },
  // Comparação de stablecoins (e outras listas curtas): só ids, em dólar.
  { re: /^\/coins\/markets$/, params: { vs_currency: /^usd$/, ids: /^[a-z0-9-]{1,60}(?:,[a-z0-9-]{1,60}){0,19}$/, sparkline: /^false$/ }, ttl: 300 },
  { re: /^\/coins\/[a-z0-9-]{1,80}\/market_chart$/, params: { vs_currency: /^usd$/, days: /^(?:30|90|180)$/, interval: /^daily$/ }, ttl: 3600 },
  { re: /^\/news$/, params: { coin_id: /^[a-z0-9-]{1,80}$/, page: /^[1-3]$/ }, ttl: 1800 },
  { re: /^\/coins\/[a-z0-9-]{1,80}$/, params: { localization: /^(true|false)$/, tickers: /^(true|false)$/, market_data: /^(true|false)$/, community_data: /^(true|false)$/, developer_data: /^(true|false)$/, sparkline: /^(true|false)$/ }, ttl: 600 },
]

const BASE_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
}

/** CORS only for the local web preview (the Android app sends no Origin). */
function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') ?? ''
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)
    ? { 'access-control-allow-origin': o, 'access-control-allow-headers': 'x-app-token, authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE', vary: 'origin' }
    : {}
}

function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...BASE_HEADERS, ...cors(req) } })
}

export default {
  /** The radar robot runs on a schedule (wrangler.toml [triggers]). */
  async scheduled(e: ScheduledController, env: Env, ctx: ExecutionContext) {
    if (e.cron === '*/15 * * * *') ctx.waitUntil(refreshNarratives(env, ctx))
    else ctx.waitUntil(runRadar(env).then(() => undefined))
  },
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) })
    const url = new URL(req.url)
    if (url.pathname === '/health') return json(req, 200, { ok: true })
    if (url.pathname === '/icon.png' && req.method === 'GET')
      return new Response(Uint8Array.from(atob(ICON_PNG_B64), (c) => c.charCodeAt(0)), { headers: { ...BASE_HEADERS, 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } })
    // Lets wallets check that the Paper Trail app (release key) belongs to this domain.
    if (url.pathname === '/.well-known/assetlinks.json' && req.method === 'GET')
      return new Response(JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'], target: { namespace: 'android_app', package_name: 'fun.papertrail.app', sha256_cert_fingerprints: ['DB:69:27:FD:D8:C2:B8:43:95:94:57:B8:4D:02:5E:7E:BE:A8:0A:7E:A6:B4:7D:34:5F:BD:E4:57:0A:E6:13:46', '95:CF:5D:CD:69:F9:58:9F:82:7F:89:F0:83:0D:F3:3B:98:30:3B:A8:29:C5:36:06:7F:69:54:EB:30:14:75:3D', '7F:6F:69:5A:A9:7E:96:A0:74:4A:44:9A:A0:89:E6:26:F6:9D:3E:F5:D7:8F:2D:3C:5E:09:FE:F2:2E:B2:7A:13'] } }]), { headers: { ...BASE_HEADERS, 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } })
    const isAccount = url.pathname.startsWith('/auth/') || url.pathname === '/profile' || url.pathname === '/community/vote'
    if (!isAccount && req.method !== 'GET') return json(req, 405, { error: 'method not allowed' })
    if (!isAccount && url.pathname !== '/radar' && url.pathname !== '/book' && url.pathname !== '/kinds' && url.pathname !== '/community' && url.pathname !== '/leverage' && url.pathname !== '/cat' && url.pathname !== '/narratives' && url.pathname !== '/spark' && url.pathname !== '/entry' && (!url.pathname.startsWith('/cg/') || url.pathname.length > 1500)) return json(req, 404, { error: 'not found' })
    if (env.APP_TOKEN && req.headers.get('x-app-token') !== env.APP_TOKEN) return json(req, 401, { error: 'unauthorized' })

    if (env.LIMITER) {
      const ip = req.headers.get('cf-connecting-ip') ?? 'unknown'
      // Sign-in and profile calls get their own budget, so loading market data never blocks a sign-in.
      const { success } = await env.LIMITER.limit({ key: isAccount ? `acct:${ip}` : ip })
      if (!success) return json(req, 429, { error: 'too many requests' })
    }
    if (env.LIMITER_ALL && !(await env.LIMITER_ALL.limit({ key: 'all' })).success) return json(req, 429, { error: 'busy, try again soon' })

    if (isAccount) return account(req, env, url.pathname, ctx)
    if (url.pathname === '/radar') {
      const r = ((await env.PROFILES.get('radar:latest', 'json')) as Radar | null) ?? (await runRadar(env))
      return new Response(JSON.stringify({ ...r, all: undefined }), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=30', 'x-data-source': 'CoinGecko API', ...cors(req) } })
    }

    if (url.pathname === '/community') {
      const list = (url.searchParams.get('t') ?? '').split(',').slice(0, 30)
      return new Response(JSON.stringify(await counts(env, list)), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=20', 'x-data-source': 'Paper Trail community', ...cors(req) } })
    }

    if (url.pathname === '/leverage') {
      const r = await leverage(env, ctx, url.searchParams.get('coin') ?? '', url.searchParams.get('sym') ?? '')
      if (!r) return json(req, 400, { error: 'bad request' })
      return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=300', 'x-data-source': 'CoinGecko API (derivatives)', ...cors(req) } })
    }

    if (url.pathname === '/narratives') {
      return new Response(JSON.stringify(await narratives(env)), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=300', 'x-data-source': 'CoinGecko API (onchain categories)', ...cors(req) } })
    }
    if (url.pathname === '/spark') {
      const r = await sparks(env, ctx, (url.searchParams.get('t') ?? '').split(',').slice(0, 12))
      return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=900', 'x-data-source': 'CoinGecko API (onchain OHLCV)', ...cors(req) } })
    }
    if (url.pathname === '/entry') {
      const r = await entryOf(env, ctx, url.searchParams.get('w') ?? '', url.searchParams.get('m') ?? '')
      return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=3600', 'x-data-source': 'Solana RPC + CoinGecko API (onchain OHLCV)', ...cors(req) } })
    }
    if (url.pathname === '/cat') {
      const r = await category(env, ctx, url.searchParams.get('id') ?? '')
      if (!r) return json(req, 400, { error: 'bad request' })
      return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=300', 'x-data-source': 'CoinGecko API (onchain categories)', ...cors(req) } })
    }

    if (url.pathname === '/book') {
      const a = url.searchParams.get('a') ?? ''
      if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return json(req, 400, { error: 'bad address' })
      try {
        const b = await walletBook(env, ctx, a)
        if (!b) return json(req, 503, { error: 'history unavailable' })
        return new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=600', 'x-data-source': 'Helius', ...cors(req) } })
      } catch (e) {
        return json(req, 502, { error: 'history unavailable', why: String((e as Error).message).slice(0, 80) })
      }
    }
    if (url.pathname === '/kinds') {
      const list = (url.searchParams.get('a') ?? '').split(',').slice(0, 50)
      try {
        const k = await kinds(env, list)
        return new Response(JSON.stringify(k), { headers: { 'content-type': 'application/json', ...BASE_HEADERS, 'cache-control': 'public, max-age=3600', 'x-data-source': 'Solana RPC', ...cors(req) } })
      } catch (e) {
        return json(req, 502, { error: 'solana rpc unavailable', why: String((e as Error).message).slice(0, 200) })
      }
    }

    const path = url.pathname.slice(3) // keeps the leading slash
    const rule = RULES.find((r) => r.re.test(path))
    if (!rule) return json(req, 403, { error: 'path not allowed' })

    // Rebuild the query from known, valid parameters only.
    const q = new URLSearchParams()
    for (const [k, v] of url.searchParams) {
      const ok = rule.params[k]
      if (!ok || !ok.test(v)) return json(req, 400, { error: `bad parameter: ${k.slice(0, 20)}` })
      q.set(k, v)
    }
    const qs = q.toString()
    const target = `${UPSTREAM}${path}${qs ? `?${qs}` : ''}`

    const cache = caches.default
    const cacheKey = new Request(target, { method: 'GET' })
    const hit = await cache.match(cacheKey)
    if (hit) return new Response(hit.body, { status: hit.status, headers: { ...Object.fromEntries(hit.headers), ...cors(req) } })

    const upstream = await fetch(target, { headers: { accept: 'application/json', 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
    const headers = {
      'content-type': 'application/json',
      ...BASE_HEADERS,
      'cache-control': upstream.ok ? `public, max-age=${rule.ttl}` : 'no-store',
      'x-data-source': 'CoinGecko API',
    }
    // Upstream errors are not passed through verbatim.
    if (!upstream.ok) return json(req, upstream.status === 404 ? 404 : 502, { error: `coingecko ${upstream.status}` })
    const res = new Response(upstream.body, { status: 200, headers })
    ctx.waitUntil(cache.put(cacheKey, res.clone()))
    return new Response(res.body, { status: 200, headers: { ...headers, ...cors(req) } })
  },
}

/** Wallet sign-in and the profile linked to it. */
async function account(req: Request, env: Env, path: string, ctx: ExecutionContext): Promise<Response> {
  try {
    if (path === '/auth/challenge' && req.method === 'POST') return json(req, 200, await challenge(env))
    if (path === '/auth/verify' && req.method === 'POST') {
      const b = (await readBody(req)) as Record<string, unknown>
      if (typeof b.address !== 'string' || typeof b.message !== 'string' || typeof b.signature !== 'string') return json(req, 400, { error: 'bad request' })
      const r = await verify(env, b.address, b.message, b.signature)
      if (!r) return json(req, 401, { error: 'signature not accepted' })
      return json(req, 200, { ...r, member: await member(env, b.address, true) })
    }
    if (path === '/community/vote' && req.method === 'POST') {
      const who = await session(env, req)
      if (!who) return json(req, 401, { error: 'sign in again' })
      const b = (await readBody(req)) as Record<string, unknown>
      const tag = b.tag === null ? null : typeof b.tag === 'string' ? b.tag : undefined
      if (typeof b.target !== 'string' || tag === undefined) return json(req, 400, { error: 'bad request' })
      // Seeker weight only when the server itself finds the Genesis Token (if no node answers, the vote counts as a normal one).
      const sgt = tag ? await seekerOf(env, ctx, who).catch(() => null) : null
      const c = await vote(env, who, b.target, tag, !!sgt)
      return c ? json(req, 200, { counts: c, mine: tag, seeker: sgt ?? null }) : json(req, 400, { error: 'vote not accepted' })
    }
    if (path === '/profile') {
      const who = await session(env, req)
      if (!who) return json(req, 401, { error: 'sign in again' })
      const key = `p:${who}`
      if (req.method === 'GET') {
        const p = await env.PROFILES.get(key, 'json')
        return json(req, 200, { profile: p ?? null, member: await member(env, who, true), votes: await myVotes(env, who) })
      }
      if (req.method === 'PUT') {
        const p = clean(await readBody(req))
        if (!p) return json(req, 400, { error: 'bad profile' })
        const before = (await env.PROFILES.get(key, 'json')) as CloudProfile | null
        await env.PROFILES.put(key, JSON.stringify(p))
        await syncWatch(env, before, p)
        return json(req, 200, { ok: true, updatedAt: p.updatedAt })
      }
      if (req.method === 'DELETE') {
        await syncWatch(env, (await env.PROFILES.get(key, 'json')) as CloudProfile | null, null)
        await eraseVotes(env, who)
        await env.PROFILES.delete(key)
        await env.PROFILES.delete(`m:${who}`)
        return json(req, 200, { ok: true })
      }
    }
    return json(req, 404, { error: 'not found' })
  } catch {
    return json(req, 400, { error: 'bad request' })
  }
}
