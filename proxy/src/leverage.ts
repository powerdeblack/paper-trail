// Leverage on a token: open perpetual bets (open interest) and funding on Binance Futures and Hyperliquid,
// from CoinGecko's derivatives exchange tickers. The full lists are large, so the Worker reads them
// (cached 15 min) and returns only the summary for one coin.

export interface LeverageEnv {
  COINGECKO_API_KEY: string
}

const UPSTREAM = 'https://pro-api.coingecko.com/api/v3'
const VENUES: [string, string][] = [
  ['binance_futures', 'Binance'],
  ['hyperliquid', 'Hyperliquid'],
]

type Ticker = { base?: string; coin_id?: string | null; contract_type?: string; funding_rate?: number | null; open_interest_usd?: number | null; expired_at?: unknown }

async function tickers(env: LeverageEnv, ctx: ExecutionContext, id: string): Promise<Ticker[]> {
  const url = `${UPSTREAM}/derivatives/exchanges/${id}?include_tickers=unexpired`
  const key = new Request(url)
  const hit = await caches.default.match(key)
  if (hit) return ((await hit.json()) as { tickers?: Ticker[] }).tickers ?? []
  const r = await fetch(url, { headers: { accept: 'application/json', 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
  if (!r.ok) throw new Error(`coingecko ${r.status}`)
  const body = (await r.json()) as { tickers?: Ticker[] }
  // Keep only what we use, so the cache entry is small.
  const slim = (body.tickers ?? []).filter((x) => x.contract_type === 'perpetual').map((x) => ({ base: x.base, coin_id: x.coin_id, funding_rate: x.funding_rate, open_interest_usd: x.open_interest_usd }))
  ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify({ tickers: slim }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=900' } })))
  return slim
}

/** "1000BONK", "kBONK" → "BONK" */
const norm = (b: string) => b.toUpperCase().replace(/^(?:1000000|1000|K)(?=[A-Z])/, '')

export async function leverage(env: LeverageEnv, ctx: ExecutionContext, coin: string, symbol: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(coin) || !/^[A-Za-z0-9]{1,20}$/.test(symbol)) return null
  const sym = symbol.toUpperCase()
  const venues: { name: string; oi: number; funding: number | null }[] = []
  for (const [id, name] of VENUES) {
    let list: Ticker[] = []
    try {
      list = await tickers(env, ctx, id)
    } catch {
      continue
    }
    // Same coin by CoinGecko id; by symbol only when the ticker has no id or a scaled id ("1000bonk").
    const mine = list.filter((x) => x.coin_id === coin || ((!x.coin_id || /^1000/.test(x.coin_id)) && x.base && norm(x.base) === sym))
    if (!mine.length) continue
    const oi = mine.reduce((s, x) => s + (x.open_interest_usd ?? 0), 0)
    const fr = mine.filter((x) => typeof x.funding_rate === 'number')
    const funding = fr.length ? (oi ? fr.reduce((s, x) => s + x.funding_rate! * (x.open_interest_usd ?? 0), 0) / Math.max(1, fr.reduce((s, x) => s + (x.open_interest_usd ?? 0), 0)) : fr[0].funding_rate!) : null
    venues.push({ name, oi, funding })
  }
  const oi = venues.reduce((s, v) => s + v.oi, 0)
  const withF = venues.filter((v) => v.funding != null && v.oi > 0)
  const funding = withF.length ? withF.reduce((s, v) => s + v.funding! * v.oi, 0) / withF.reduce((s, v) => s + v.oi, 0) : null
  return { oi, funding, venues, at: new Date().toISOString() }
}
