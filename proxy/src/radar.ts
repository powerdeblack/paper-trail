// Radar: a robot that reads the CoinGecko on-chain feed every few minutes and ranks "hot clues".
//
// Each run reads the newest Solana pools and the trending ones, compares each pool with what it saw
// on the previous run (kept in KV), and fires rules for known patterns: liquidity arriving or being
// pulled, a new pool that already moves a lot of money, sellers outnumbering buyers in a drop, a spike
// with many buyers, and volume far above the pool's size. Every clue keeps the numbers that fired it,
// so the app can show the facts (CoinGecko) apart from the rule (Paper Trail).

export interface RadarEnv {
  COINGECKO_API_KEY: string
  PROFILES: KVNamespace
}

const UPSTREAM = 'https://pro-api.coingecko.com/api/v3/onchain/networks/solana'

export type ClueKind = 'liq_in' | 'liq_out' | 'new_money' | 'dump' | 'spike' | 'churn'
export type Clue = {
  id: string
  kind: ClueKind
  score: number
  pool: string
  token: string
  name: string
  dex: string
  createdAt: string
  reserveUsd: number
  prevReserveUsd?: number
  volH1: number
  priceH1: number
  buyersH1: number
  sellersH1: number
  firstSeen: string
  seenAt: string
  /** Token icon (CoinGecko), https only. */
  img?: string
  /** Other patterns the same pool fired. */
  also?: ClueKind[]
}
/** Tokens quentes do dia: o ranking de tendência de 24 h da CoinGecko, um token por linha (a maior pool dele). */
export type Hot = { token: string; img?: string; name: string; pool: string; dex: string; createdAt: string; reserveUsd: number; vol24: number; price24: number; buyers24: number; sellers24: number; cap: number; trades24: number; traders24: number }
export type Radar = { at: string; runs: number; scanned: number; clues: Clue[]; all?: Clue[]; base?: Baseline; hot?: Hot[] }

type Pool = {
  img?: string
  address: string
  name: string
  dex: string
  token: string
  createdAt: string
  reserve: number
  volH1: number
  volH24: number
  priceH1: number
  buyersH1: number
  sellersH1: number
  priceH24: number
  buyers24: number
  sellers24: number
  /** For the baseline: value of the token and 24 h trading. */
  cap: number
  trades24: number
  traders24: number
}

/** Live baseline: quantiles (every 5%, 21 points) of what Solana pools look like right now. */
export type Baseline = { n: number; at: string; ratio: number[]; perTrader: number[]; tradesPer: number[] }

const n = (v: unknown) => {
  const x = typeof v === 'number' ? v : parseFloat(String(v ?? '0'))
  return Number.isFinite(x) ? x : 0
}

async function pools(env: RadarEnv, path: string): Promise<Pool[]> {
  const r = await fetch(`${UPSTREAM}${path}${path.includes('?') ? '&' : '?'}include=base_token`, { headers: { accept: 'application/json', 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
  if (!r.ok) return []
  const j = (await r.json()) as { data?: any[]; included?: any[] }
  // Ícone de cada token, vindo junto (include=base_token). Só https e sem a imagem padrão de "sem ícone".
  const imgs = new Map<string, string>()
  for (const x of j.included ?? []) {
    const u = String(x?.attributes?.image_url ?? '')
    if (/^https:\/\/[^\s"']{8,300}$/.test(u) && !/missing/i.test(u)) imgs.set(String(x.id), u)
  }
  return (j.data ?? []).map((p) => {
    const a = p.attributes ?? {}
    return {
      img: imgs.get(String(p.relationships?.base_token?.data?.id ?? '')),
      address: String(a.address ?? ''),
      name: String(a.name ?? '').slice(0, 60),
      dex: String(p.relationships?.dex?.data?.id ?? ''),
      token: String(p.relationships?.base_token?.data?.id ?? '').replace(/^solana_/, ''),
      createdAt: String(a.pool_created_at ?? ''),
      reserve: n(a.reserve_in_usd),
      volH1: n(a.volume_usd?.h1),
      volH24: n(a.volume_usd?.h24),
      priceH1: n(a.price_change_percentage?.h1),
      buyersH1: n(a.transactions?.h1?.buyers),
      sellersH1: n(a.transactions?.h1?.sellers),
      priceH24: n(a.price_change_percentage?.h24),
      buyers24: n(a.transactions?.h24?.buyers),
      sellers24: n(a.transactions?.h24?.sellers),
      cap: n(a.market_cap_usd) || n(a.fdv_usd),
      trades24: n(a.transactions?.h24?.buys) + n(a.transactions?.h24?.sells),
      traders24: n(a.transactions?.h24?.unique_traders) || n(a.transactions?.h24?.buyers) + n(a.transactions?.h24?.sellers),
    }
  }).filter((p) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.address) && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.token))
}

/** Rules. Returns [kind, score] for each pattern the pool matches. Scores are relative heat, 0–100. */
function rules(p: Pool, prev: number | undefined, now: number): [ClueKind, number][] {
  const out: [ClueKind, number][] = []
  const ageH = (now - Date.parse(p.createdAt)) / 3600_000
  const cap = (x: number) => Math.max(0, Math.min(100, Math.round(x)))
  if (prev && prev >= 5_000) {
    const ch = p.reserve / prev - 1
    if (ch >= 0.5 && p.reserve - prev >= 20_000) out.push(['liq_in', cap(40 + ch * 30 + Math.log10(p.reserve - prev) * 5)])
    if (ch <= -0.4 && prev - p.reserve >= 10_000) out.push(['liq_out', cap(55 + -ch * 45)])
  }
  if (ageH >= 0 && ageH <= 1 && p.reserve >= 50_000 && p.volH1 >= p.reserve) out.push(['new_money', cap(45 + Math.log10(p.volH1) * 6)])
  if (p.priceH1 <= -20 && p.sellersH1 >= 20 && p.sellersH1 > p.buyersH1 * 1.5) out.push(['dump', cap(40 + -p.priceH1 / 2 + p.sellersH1 / 20)])
  if (p.priceH1 >= 50 && p.buyersH1 >= 100) out.push(['spike', cap(35 + Math.log2(p.priceH1) * 5 + p.buyersH1 / 50)])
  if (p.reserve >= 10_000 && p.volH1 >= p.reserve * 5) out.push(['churn', cap(30 + (p.volH1 / p.reserve) * 2)])
  return out
}

/** One radar run: read, compare, score, keep the 30 hottest clues (clues fade after 6 hours). */
export async function runRadar(env: RadarEnv): Promise<Radar> {
  const now = Date.now()
  const iso = new Date(now).toISOString()
  const [fresh, trending, trending2, top, day1, day2] = await Promise.all([
    pools(env, '/new_pools?page=1'),
    pools(env, '/trending_pools?duration=1h&page=1'),
    pools(env, '/trending_pools?duration=1h&page=2'),
    // Top pools by volume: they keep the baseline from being only the hottest tokens.
    pools(env, '/pools?page=1&sort=h24_volume_usd_desc'),
    // Tokens quentes do dia: tendência de 24 h.
    pools(env, '/trending_pools?duration=24h&page=1'),
    pools(env, '/trending_pools?duration=24h&page=2'),
  ])
  const all = new Map<string, Pool>()
  for (const p of [...fresh, ...trending, ...trending2]) all.set(p.address, p)
  const sample = new Map(all)
  for (const p of top) sample.set(p.address, p)

  const prevSeen = ((await env.PROFILES.get('radar:seen', 'json')) as Record<string, number> | null) ?? {}
  const old = ((await env.PROFILES.get('radar:latest', 'json')) as Radar | null) ?? { at: iso, runs: 0, scanned: 0, clues: [] }

  const byId = new Map((old.all ?? old.clues).filter((c) => now - Date.parse(c.seenAt) < 6 * 3600_000).map((c) => [c.id, c]))
  for (const p of all.values()) {
    for (const [kind, score] of rules(p, prevSeen[p.address], now)) {
      const id = `${kind}:${p.address}`
      const before = byId.get(id)
      byId.set(id, {
        id,
        kind,
        score,
        pool: p.address,
        token: p.token,
        name: p.name,
        dex: p.dex,
        createdAt: p.createdAt,
        reserveUsd: Math.round(p.reserve),
        prevReserveUsd: prevSeen[p.address] ? Math.round(prevSeen[p.address]) : undefined,
        volH1: Math.round(p.volH1),
        priceH1: Math.round(p.priceH1 * 10) / 10,
        buyersH1: p.buyersH1,
        sellersH1: p.sellersH1,
        firstSeen: before?.firstSeen ?? iso,
        seenAt: iso,
        img: p.img ?? before?.img,
      })
    }
  }
  // Heat fades with time since the clue was last confirmed.
  const heat = (c: Clue) => c.score * Math.pow(0.5, (now - Date.parse(c.seenAt)) / (2 * 3600_000))
  const ranked = [...byId.values()].sort((a, b) => heat(b) - heat(a))
  // One line per pool: the hottest pattern leads, the others ride along as extra tags.
  const perPool = new Map<string, Clue>()
  for (const c of ranked) {
    const lead = perPool.get(c.pool)
    if (!lead) perPool.set(c.pool, { ...c, also: [] })
    else if (!lead.also!.includes(c.kind)) lead.also!.push(c.kind)
  }
  const clues = [...perPool.values()].slice(0, 30)

  // Remember liquidity per pool for the next comparison (keep the last 400 pools).
  const seen: Record<string, number> = { ...prevSeen }
  for (const p of all.values()) {
    delete seen[p.address] // re-insert so the newest stay at the end
    seen[p.address] = p.reserve
  }
  const keys = Object.keys(seen)
  for (const k of keys.slice(0, Math.max(0, keys.length - 400))) delete seen[k]

  // Baseline: mixes this run's pools with the last runs' samples (up to 600), then takes quantiles.
  type S = [number, number, number]
  const prevS = ((await env.PROFILES.get('radar:samples', 'json')) as S[] | null) ?? []
  const nowS: S[] = [...sample.values()]
    .filter((p) => p.cap >= 10_000 && p.traders24 >= 20 && p.volH24 > 0)
    .map((p) => [p.volH24 / p.cap, p.volH24 / p.traders24, p.trades24 / p.traders24])
  const samples = [...nowS, ...prevS].slice(0, 600)
  const q = (xs: number[]) => {
    const v = [...xs].sort((a, b) => a - b)
    return Array.from({ length: 21 }, (_, i) => Math.round(v[Math.min(v.length - 1, Math.floor((i / 20) * (v.length - 1)))] * 1000) / 1000)
  }
  const base: Baseline | undefined = samples.length >= 30 ? { n: samples.length, at: iso, ratio: q(samples.map((x) => x[0])), perTrader: q(samples.map((x) => x[1])), tradesPer: q(samples.map((x) => x[2])) } : old.base

  // Um token por linha, na ordem da CoinGecko; fora SOL e stablecoins (são o outro lado dos negócios).
  const SKIP = new Set(['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'])
  const hotSeen = new Set<string>()
  const hot: Hot[] = []
  for (const p of [...day1, ...day2]) {
    if (SKIP.has(p.token) || hotSeen.has(p.token)) continue
    hotSeen.add(p.token)
    hot.push({ token: p.token, img: p.img, name: p.name, pool: p.address, dex: p.dex, createdAt: p.createdAt, reserveUsd: Math.round(p.reserve), vol24: Math.round(p.volH24), price24: p.priceH24, buyers24: p.buyers24, sellers24: p.sellers24, cap: Math.round(p.cap), trades24: p.trades24, traders24: p.traders24 })
    if (hot.length >= 25) break
  }

  const radar: Radar = { at: iso, runs: old.runs + 1, scanned: all.size, clues, all: ranked.slice(0, 80), base, hot: hot.length ? hot : old.hot }
  await Promise.all([env.PROFILES.put('radar:latest', JSON.stringify(radar)), env.PROFILES.put('radar:seen', JSON.stringify(seen)), env.PROFILES.put('radar:samples', JSON.stringify(samples))])
  return radar
}
