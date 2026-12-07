// Categorias do Raio-X: as pools de uma categoria onchain da CoinGecko (jogos, IA, memes…) misturam todas as redes.
// O Worker lê algumas páginas, fica só com a Solana, um token por linha (a maior pool dele), e guarda 15 min.

export interface CatEnv {
  COINGECKO_API_KEY: string
}

const UPSTREAM = 'https://pro-api.coingecko.com/api/v3'
// Só as categorias que fazem sentido na Solana; o rótulo é traduzido no app.
export const CATS = ['gaming', 'ai', 'ai-agents', 'meme', 'animal', 'dog', 'cat', 'defi', 'perpetuals-platforms', 'tokenized-stocks', 'pump-fun', 'nft', 'dao', 'bots'] as const
// SOL, USDC e USDT aparecem como base em pools de várias categorias: não são da categoria.
const SKIP = new Set(['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'])
const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const n = (v: unknown) => {
  const x = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : 0
  return Number.isFinite(x) ? x : 0
}

export type CatToken = { token: string; symbol: string; name: string; img?: string; pool: string; dex: string; price: number; ch24: number; vol24: number; liq: number; cap: number; tx24: number; createdAt: string }

export async function category(env: CatEnv, ctx: ExecutionContext, id: string): Promise<{ id: string; at: string; tokens: CatToken[] } | null> {
  if (!(CATS as readonly string[]).includes(id)) return null
  const key = new Request(`https://cache.local/cat2/${id}`)
  const hit = await caches.default.match(key)
  if (hit) return (await hit.json()) as { id: string; at: string; tokens: CatToken[] }
  const pages = await Promise.all(
    [1, 2, 3, 4, 5, 6, 7, 8].map((p) =>
      fetch(`${UPSTREAM}/onchain/categories/${id}/pools?sort=h24_volume_usd_desc&include=base_token&page=${p}`, { headers: { accept: 'application/json', 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
        .then((r) => (r.ok ? (r.json() as Promise<{ data?: any[]; included?: any[] }>) : { data: [], included: [] }))
        .catch(() => ({ data: [], included: [] })),
    ),
  )
  const toks = new Map<string, any>()
  for (const pg of pages) for (const x of pg.included ?? []) toks.set(String(x.id), x.attributes ?? {})
  const seen = new Set<string>()
  const out: CatToken[] = []
  for (const pg of pages)
    for (const p of pg.data ?? []) {
      if (p.relationships?.network?.data?.id !== 'solana') continue
      const tid = String(p.relationships?.base_token?.data?.id ?? '')
      const tk = toks.get(tid) ?? {}
      const token = String(tk.address ?? tid.replace(/^solana_/, ''))
      if (!SOL.test(token) || seen.has(token) || SKIP.has(token)) continue
      seen.add(token)
      const a = p.attributes ?? {}
      const img = String(tk.image_url ?? '')
      out.push({
        token,
        symbol: String(tk.symbol ?? '').slice(0, 20),
        name: String(tk.name ?? a.name ?? '').slice(0, 60),
        img: /^https:\/\/[^\s"']{8,300}$/.test(img) && !/missing/i.test(img) ? img : undefined,
        pool: String(a.address ?? ''),
        dex: String(p.relationships?.dex?.data?.id ?? ''),
        price: n(a.base_token_price_usd),
        ch24: n(a.price_change_percentage?.h24),
        vol24: Math.round(n(a.h24_volume_usd)),
        liq: Math.round(n(a.reserve_in_usd)),
        cap: Math.round(n(a.market_cap_usd) || n(a.fdv_usd)),
        tx24: n(a.h24_tx_count),
        createdAt: String(a.pool_created_at ?? ''),
      })
    }
  out.sort((a, b) => b.vol24 - a.vol24)
  const body = { id, at: new Date().toISOString(), tokens: out.slice(0, 25) }
  // Resposta vazia (CoinGecko fora ou limite) não fica guardada.
  if (out.length) ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=900' } })))
  return body
}
