/**
 * Radar: o robô do servidor lê as pools novas e em alta da Solana (CoinGecko) a cada 5 minutos,
 * compara com a leitura anterior e ranqueia as pistas quentes. Aqui o app só lê o ranking
 * e escreve cada pista em texto, com os números que a dispararam.
 */
import { usdShort } from './analysis'
import { loc, t } from './i18n'

const num = (v: number) => v.toLocaleString(loc(), { maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 })

const PROXY = process.env.EXPO_PUBLIC_PROXY_URL

export type ClueKind = 'liq_in' | 'liq_out' | 'new_money' | 'dump' | 'spike' | 'churn'
export type Clue = {
  img?: string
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
  also?: ClueKind[]
  /** Quantos tokens diferentes no radar têm este mesmo nome (cópias são comuns na pump.fun). */
  twins?: number
}
/** Retrato atual das pools da Solana (quantis a cada 5%), para comparar um token com os outros. */
export type Baseline = { n: number; at: string; ratio: number[]; perTrader: number[]; tradesPer: number[] }
/** Tokens quentes do dia: ranking de tendência de 24 h da CoinGecko, um token por linha. */
export type Hot = { token: string; img?: string; name: string; pool: string; dex: string; createdAt: string; reserveUsd: number; vol24: number; price24: number; buyers24: number; sellers24: number; cap: number; trades24: number; traders24: number }
export type Radar = { at: string; runs: number; scanned: number; clues: Clue[]; base?: Baseline; hot?: Hot[] }

const SAFE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export async function fetchRadar(): Promise<Radar> {
  if (!PROXY) throw new Error(t('O radar precisa do servidor do Paper Trail.'))
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 15000)
  const r = await fetch(`${PROXY}/radar`, { signal: ctl.signal }).finally(() => clearTimeout(timer))
  if (!r.ok) throw new Error(t('O radar não respondeu ({s}).', { s: r.status }))
  const j = (await r.json()) as Radar
  // Só passa adiante pistas com endereços válidos, e uma por token (a de maior nota).
  const best = new Map<string, Clue>()
  for (const c of j.clues ?? []) if (SAFE.test(c.token) && SAFE.test(c.pool) && (!best.has(c.token) || best.get(c.token)!.score < c.score)) best.set(c.token, c)
  // Tokens diferentes com o mesmo nome: o endereço curto separa um do outro.
  const count = new Map<string, number>()
  for (const c of best.values()) count.set(c.name, (count.get(c.name) ?? 0) + 1)
  const clues = [...best.values()].map((c) => {
    const n = count.get(c.name) ?? 1
    if (n < 2) return c
    const [base, ...quote] = c.name.split(' / ')
    return { ...c, twins: n, name: [`${base} (${c.token.slice(0, 4)}…${c.token.slice(-4)})`, ...quote].join(' / ') }
  })
  return { ...j, clues: clues.sort((a, b) => b.score - a.score) }
}

const TAGS: Record<ClueKind, string> = { liq_in: 'ENTRANDO', liq_out: 'SAINDO', new_money: 'NOVA', dump: 'QUEDA', spike: 'ALTA', churn: 'GIRO' }
export const tagOf = (k: ClueKind) => t(TAGS[k])

/** Selo, cor e texto de cada padrão. */
export function describe(c: Clue): { tag: string; color: 'green' | 'red' | 'purple' | 'orange'; title: string; fact: string } {
  const ageMin = Math.max(1, Math.round((Date.now() - Date.parse(c.createdAt)) / 60000))
  const age = ageMin < 60 ? t('{n} min', { n: ageMin }) : t('{n} h', { n: Math.round(ageMin / 60) })
  switch (c.kind) {
    case 'liq_in':
      return { tag: t('ENTRANDO'), color: 'green', title: t('Liquidez entrando em {n}', { n: c.name }), fact: t('a pool foi de {a} para {b} entre duas leituras do radar', { a: usdShort(c.prevReserveUsd ?? 0), b: usdShort(c.reserveUsd) }) }
    case 'liq_out':
      return { tag: t('SAINDO'), color: 'red', title: t('Liquidez saindo de {n}', { n: c.name }), fact: t('a pool caiu de {a} para {b} entre duas leituras do radar', { a: usdShort(c.prevReserveUsd ?? 0), b: usdShort(c.reserveUsd) }) }
    case 'new_money':
      return { tag: t('NOVA'), color: 'purple', title: t('Pool nova com dinheiro: {n}', { n: c.name }), fact: t('nasceu há {a} e já girou {v} na última hora, com {r} de liquidez', { a: age, v: usdShort(c.volH1), r: usdShort(c.reserveUsd) }) }
    case 'dump':
      return { tag: t('QUEDA'), color: 'red', title: t('Vendedores em fila em {n}', { n: c.name }), fact: t('caiu {p}% em 1 hora · {s} vendedores contra {b} compradores', { p: num(Math.abs(c.priceH1)), s: num(c.sellersH1), b: num(c.buyersH1) }) }
    case 'spike':
      return { tag: t('ALTA'), color: 'green', title: t('Disparada em {n}', { n: c.name }), fact: c.priceH1 >= 100000 ? t('o preço saiu de quase zero: mais de 1.000× em 1 hora, com {b} compradores', { b: num(c.buyersH1) }) : c.priceH1 >= 900 ? t('o preço se multiplicou por {x} em 1 hora, com {b} compradores', { x: num(1 + c.priceH1 / 100), b: num(c.buyersH1) }) : t('subiu {p}% em 1 hora com {b} compradores', { p: num(c.priceH1), b: num(c.buyersH1) }) }
    case 'churn':
      return { tag: t('GIRO'), color: 'orange', title: t('Giro acima do tamanho em {n}', { n: c.name }), fact: t('girou {v} em 1 hora com só {r} de liquidez ({x}× o tamanho da pool)', { v: usdShort(c.volH1), r: usdShort(c.reserveUsd), x: Math.round(c.volH1 / Math.max(1, c.reserveUsd)) }) }
  }
}

/** Como o robô decide (mostrado na tela do radar: são regras do Paper Trail, não da CoinGecko). */
export const RULES: { tag: string; rule: string }[] = [
  { tag: 'ENTRANDO', rule: 'A liquidez da pool cresceu 50% ou mais (e pelo menos US$ 20 mil) desde a leitura anterior.' },
  { tag: 'SAINDO', rule: 'A liquidez caiu 40% ou mais (e pelo menos US$ 10 mil) desde a leitura anterior.' },
  { tag: 'NOVA', rule: 'Pool com menos de 1 hora, pelo menos US$ 50 mil de liquidez e volume da hora maior que a liquidez.' },
  { tag: 'QUEDA', rule: 'Preço caiu 20% ou mais em 1 hora, com pelo menos 1,5 vendedor para cada comprador.' },
  { tag: 'ALTA', rule: 'Preço subiu 50% ou mais em 1 hora, com pelo menos 100 compradores.' },
  { tag: 'GIRO', rule: 'O volume de 1 hora passou de 5 vezes a liquidez da pool: pode ser negociação repetida entre poucas carteiras.' },
]

/** Em que percentil (0–100) um valor cai, dentro dos quantis da base. */
export function rankIn(q: number[], x: number): number {
  if (!q.length) return 50
  if (x <= q[0]) return 0
  for (let i = 1; i < q.length; i++) {
    if (x <= q[i]) {
      const span = q[i] - q[i - 1]
      const f = span > 0 ? (x - q[i - 1]) / span : 0
      return Math.round(((i - 1 + f) / (q.length - 1)) * 100)
    }
  }
  return 100
}

let baseCache: { at: number; base?: Baseline } | null = null
/** Base do radar, lida no máximo a cada 10 minutos. */
export async function loadBaseline(): Promise<Baseline | undefined> {
  if (baseCache && Date.now() - baseCache.at < 600_000) return baseCache.base
  const r = await fetchRadar().catch(() => null)
  baseCache = { at: Date.now(), base: r?.base }
  return r?.base
}
