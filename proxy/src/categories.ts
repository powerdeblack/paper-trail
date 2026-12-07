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

export type CatToken = { token: string; symbol: string; name: string; img?: string; pool: string; dex: string; price: number; ch24: number; ch6: number; vol24: number; liq: number; cap: number; tx24: number; createdAt: string }

export async function category(env: CatEnv, ctx: ExecutionContext, id: string, cachedOnly = false): Promise<{ id: string; at: string; tokens: CatToken[] } | null> {
  if (!(CATS as readonly string[]).includes(id)) return null
  const key = new Request(`https://cache.local/cat3/${id}`)
  const hit = await caches.default.match(key)
  if (hit) return (await hit.json()) as { id: string; at: string; tokens: CatToken[] }
  if (cachedOnly) return null
  let failed = false
  const pages = await Promise.all(
    [1, 2, 3, 4, 5, 6, 7, 8].map((p) =>
      fetch(`${UPSTREAM}/onchain/categories/${id}/pools?sort=h24_volume_usd_desc&include=base_token&page=${p}`, { headers: { accept: 'application/json', 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
        .then((r) => {
          if (!r.ok) failed = true
          return r.ok ? (r.json() as Promise<{ data?: any[]; included?: any[] }>) : { data: [], included: [] }
        })
        .catch(() => {
          failed = true
          return { data: [], included: [] }
        }),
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
        ch6: n(a.price_change_percentage?.h6),
        vol24: Math.round(n(a.h24_volume_usd)),
        liq: Math.round(n(a.reserve_in_usd)),
        cap: Math.round(n(a.market_cap_usd) || n(a.fdv_usd)),
        tx24: n(a.h24_tx_count),
        createdAt: String(a.pool_created_at ?? ''),
      })
    }
  out.sort((a, b) => b.vol24 - a.vol24)
  const body = { id, at: new Date().toISOString(), tokens: out.slice(0, 25) }
  // Se alguma página falhou (CoinGecko fora ou limite), não guarda. Vazia de verdade (nenhuma pool na Solana) guarda.
  if (!failed) ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=900' } })))
  return body
}

/**
 * Fase de cada narrativa (categoria) agora, lida das 25 maiores da Solana em cada uma:
 * quanto dinheiro gira, quantas sobem, o momento das últimas 6 h e quanto é token novo.
 */
export type Narrative = { id: string; n: number; vol: number; breadth: number; med24: number; med6: number; fresh: number; phase: 'nascendo' | 'euforia' | 'virando' | 'esfriando' | 'fria' | 'estavel'; top: { symbol: string; img?: string; ch24: number }[] }
const clampOut = (v: number) => Math.max(-99, Math.min(9999, v))

/** Mede uma categoria: dinheiro, amplitude, momento e quanto é token novo. */
function measure(id: string, tk: CatToken[]): Narrative | null {
  if (tk.length < 5) return null
  const now = Date.now()
  // Tokens com menos de 24 h ficam fora da variação e de quantos sobem (os dois contam desde o preço de lançamento,
  // que quase sempre parece alta). Os dois números usam o mesmo grupo para não se contradizerem.
  const aged = tk.filter((x) => !x.createdAt || now - Date.parse(x.createdAt) >= 24 * 3600_000)
  const old = aged.length >= 3 ? aged : tk
  const breadth = old.filter((x) => x.ch24 > 0).length / old.length
  const clamp = (v: number) => Math.max(-95, Math.min(300, v))
  const vsum = old.reduce((s, x) => s + x.vol24, 0) || 1
  const med24 = old.reduce((s, x) => s + clamp(x.ch24) * x.vol24, 0) / vsum
  const med6 = old.reduce((s, x) => s + clamp(x.ch6) * x.vol24, 0) / vsum
  const fresh = tk.filter((x) => x.createdAt && now - Date.parse(x.createdAt) < 72 * 3600_000).length / tk.length
  const phase: Narrative['phase'] =
    med24 >= 15 && breadth >= 0.65 ? 'euforia' : med24 < -5 && med6 > 3 ? 'virando' : fresh >= 0.3 && med6 > 0 && med24 > -5 ? 'nascendo' : med24 <= -5 && med6 <= 0 ? 'fria' : (med24 > 0 && med6 < -2) || breadth < 0.4 ? 'esfriando' : 'estavel'
  return {
    id,
    n: tk.length,
    vol: tk.reduce((s, x) => s + x.vol24, 0),
    breadth,
    med24,
    med6,
    fresh,
    phase,
    top: [...tk].sort((x, y) => y.vol24 - x.vol24).filter((x, i, a) => a.findIndex((y) => y.symbol.toUpperCase() === x.symbol.toUpperCase()) === i).slice(0, 3).map((x) => ({ symbol: x.symbol, img: x.img, ch24: clampOut(x.ch24) })),
  }
}

export interface NarrEnv extends CatEnv {
  PROFILES: KVNamespace
}
type NarrStore = { at: string; cats: Record<string, { at: number; n: Narrative | null }> }

/**
 * Roda pela tarefa agendada a cada 15 min: renova as 4 categorias mais antigas (8 pedidos cada, dentro do
 * limite de pedidos de uma execução) e grava tudo numa chave só. O ciclo completo leva cerca de 1 hora.
 */
export async function refreshNarratives(env: NarrEnv, ctx: ExecutionContext) {
  const store = ((await env.PROFILES.get('narr:v1', 'json')) as NarrStore | null) ?? { at: '', cats: {} }
  const order = [...CATS].sort((a, b) => (store.cats[a]?.at ?? 0) - (store.cats[b]?.at ?? 0)).slice(0, 4)
  let changed = false
  for (const id of order) {
    const c = await category(env, ctx, id).catch(() => null)
    if (!c) continue
    store.cats[id] = { at: Date.now(), n: measure(id, c.tokens) }
    changed = true
  }
  if (!changed) return
  store.at = new Date().toISOString()
  await env.PROFILES.put('narr:v1', JSON.stringify(store))
}

export async function narratives(env: NarrEnv): Promise<{ at: string; list: Narrative[] }> {
  const store = ((await env.PROFILES.get('narr:v1', { type: 'json', cacheTtl: 300 })) as NarrStore | null) ?? { at: '', cats: {} }
  const list = Object.values(store.cats)
    .filter((x) => x.n && Date.now() - x.at < 6 * 3600_000)
    .map((x) => x.n!)
    .sort((a, b) => b.vol - a.vol)
  return { at: store.at, list }
}
