// Mini gráficos de fundo das linhas de token (estilo lista de ações): os fechamentos de 7 dias, de 4 em 4 horas,
// da maior pool de cada token. Um pedido serve até 12 tokens; cada token fica guardado 30 min.

export interface SparkEnv {
  COINGECKO_API_KEY: string
}

const UPSTREAM = 'https://pro-api.coingecko.com/api/v3'
const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

async function cg(env: SparkEnv, path: string): Promise<any> {
  const r = await fetch(`${UPSTREAM}${path}`, { headers: { accept: 'application/json', 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
  return r.ok ? r.json() : null
}

async function one(env: SparkEnv, ctx: ExecutionContext, mint: string): Promise<number[]> {
  const key = new Request(`https://cache.local/spark1/${mint}`)
  const hit = await caches.default.match(key)
  if (hit) return (await hit.json()) as number[]
  let out: number[] = []
  try {
    const pools = await cg(env, `/onchain/networks/solana/tokens/${mint}/pools?page=1&sort=h24_volume_usd_liquidity_desc`)
    // O preço do token é o preço da base da pool; se o token for a cotação (ex.: SOL/USDC lido do lado do USDC), pula.
    const p = (pools?.data ?? []).find((x: any) => String(x.relationships?.base_token?.data?.id ?? '') === `solana_${mint}`)
    const addr = String(p?.attributes?.address ?? '')
    if (SOL.test(addr)) {
      const o = await cg(env, `/onchain/networks/solana/pools/${addr}/ohlcv/hour?aggregate=4&limit=42&currency=usd`)
      out = ((o?.data?.attributes?.ohlcv_list ?? []) as number[][])
        .sort((a, b) => a[0] - b[0])
        .map((c) => Number(c[4]))
        .filter((v) => Number.isFinite(v) && v > 0)
    }
  } catch {
    out = []
  }
  ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify(out), { headers: { 'cache-control': `public, max-age=${out.length ? 1800 : 300}` } })))
  return out
}

export async function sparks(env: SparkEnv, ctx: ExecutionContext, list: string[]): Promise<Record<string, number[]>> {
  const mints = [...new Set(list.filter((m) => SOL.test(m)))].slice(0, 12)
  const got = await Promise.all(mints.map((m) => one(env, ctx, m)))
  return Object.fromEntries(mints.map((m, i) => [m, got[i]]))
}
