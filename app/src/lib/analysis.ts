import { getLang, loc, t } from './i18n'
import type { Balance, HolderRow, PnlStat, PoolRow, Trade, TokenReport, WalletData } from './types'

const num = (v: string | number | null | undefined) => {
  const n = typeof v === 'string' ? parseFloat(v) : (v ?? 0)
  return Number.isFinite(n) ? n : 0
}

/** Quanto sobra ao vender `valueUsd` num pool com `reserveUsd` (metade em cada lado, produto constante). */
export function exitValueUsd(valueUsd: number, reserveUsd: number): number {
  if (valueUsd <= 0 || reserveUsd <= 0) return 0
  const r = reserveUsd / 2
  return (valueUsd * r) / (r + valueUsd)
}

export type Position = {
  address: string
  symbol: string
  name: string
  shownUsd: number
  exitUsd: number
  /** 0..1 — fatia do valor que se perde ao sair */
  impact: number
  reserveUsd: number
  h24: number
  isPump: boolean
  img?: string
  price: number
  amount: number
}

export function toPosition(b: Balance): Position {
  const shownUsd = num(b.value_usd)
  const reserveUsd = num(b.total_reserve_in_usd)
  const exitUsd = exitValueUsd(shownUsd, reserveUsd)
  return {
    address: b.address,
    symbol: b.symbol,
    name: b.name,
    shownUsd,
    exitUsd,
    impact: shownUsd > 0 ? 1 - exitUsd / shownUsd : 0,
    reserveUsd,
    h24: num(b.h24_price_change_percentage),
    isPump: b.address.endsWith('pump'),
    img: b.img,
    price: num(b.price_usd),
    amount: num(b.balance),
  }
}

export type WalletSummary = {
  positions: Position[]
  hidden: Position[]
  shownUsd: number
  exitUsd: number
  gap: number
}

export function summarizeWallet(w: WalletData): WalletSummary {
  const all = w.balances.map(toPosition).filter((p) => p.shownUsd > 0)
  const positions = all.filter((p) => p.shownUsd >= 0.005).sort((a, b) => b.shownUsd - a.shownUsd)
  const hidden = all.filter((p) => p.shownUsd < 0.005)
  const shownUsd = all.reduce((s, p) => s + p.shownUsd, 0)
  const exitUsd = all.reduce((s, p) => s + p.exitUsd, 0)
  return { positions, hidden, shownUsd, exitUsd, gap: shownUsd > 0 ? 1 - exitUsd / shownUsd : 0 }
}

/** "Top 10" sem os pools de liquidez (que a API lista como maiores carteiras). */
export function concentration(holders: HolderRow[], pools: PoolRow[], n = 10) {
  const poolAddrs = new Set(pools.map((p) => p.address))
  const real = holders.filter((h) => h.label !== 'LP' && !poolAddrs.has(h.address))
  const withLp = holders.slice(0, n).reduce((s, h) => s + num(h.percentage), 0)
  const withoutLp = real.slice(0, n).reduce((s, h) => s + num(h.percentage), 0)
  return { withLp, withoutLp, lpCount: holders.length - real.length }
}

export type Block0 = {
  block: number
  buyers: string[]
  totalUsd: number
  devJoined: boolean
  soldLater: number
  /** carteiras que compraram no bloco e já venderam depois */
}

export function block0(curve: Trade[], dev?: string | null): Block0 | null {
  if (!curve.length) return null
  const b0 = Math.min(...curve.map((t) => t[0]))
  const first = curve.filter((t) => t[0] === b0 && t[2] === 'buy')
  const buyers = [...new Set(first.map((t) => t[4]))]
  const set = new Set(buyers)
  const sellers = new Set(curve.filter((t) => t[2] === 'sell' && set.has(t[4])).map((t) => t[4]))
  return {
    block: b0,
    buyers,
    totalUsd: first.reduce((s, t) => s + t[3], 0),
    devJoined: !!dev && set.has(dev),
    soldLater: sellers.size,
  }
}

export type DevMove = { kind: 'buy' | 'sell'; usd: number; ts: string; dex: string }
export function devMoves(raw: any[], token: string): DevMove[] {
  return raw
    .map((x) => x.attributes)
    .filter((a) => a && (a.from_token_address === token || a.to_token_address === token))
    .map((a) => ({
      kind: a.kind as 'buy' | 'sell',
      usd: num(a.volume_in_usd),
      ts: a.block_timestamp as string,
      dex: a.pool_dex as string,
    }))
    .sort((a, b) => a.ts.localeCompare(b.ts))
}

/** Segundos entre a graduação e a primeira venda do criador depois dela. */
export function devSellAfterGraduation(moves: DevMove[], completedAt?: string): { seconds: number; usd: number } | null {
  if (!completedAt) return null
  const t0 = Date.parse(completedAt)
  const s = moves.find((m) => m.kind === 'sell' && Date.parse(m.ts) >= t0)
  return s ? { seconds: Math.round((Date.parse(s.ts) - t0) / 1000), usd: s.usd } : null
}

export type Flow = { inUsd: number; outUsd: number; groups: { name: string; inUsd: number; outUsd: number; kind: 'dev' | 'b0' | 'other' }[] }
export function flow(trades: Trade[], dev?: string | null, b0w: string[] = []): Flow {
  const b0 = new Set(b0w)
  const g = { dev: { inUsd: 0, outUsd: 0 }, b0: { inUsd: 0, outUsd: 0 }, other: { inUsd: 0, outUsd: 0 } }
  for (const t of trades) {
    const k = t[4] === dev ? 'dev' : b0.has(t[4]) ? 'b0' : 'other'
    if (t[2] === 'buy') g[k].inUsd += t[3]
    else g[k].outUsd += t[3]
  }
  const groups: Flow['groups'] = [
    { name: t('Criador'), ...g.dev, kind: 'dev' },
    { name: t('Bloco 0'), ...g.b0, kind: 'b0' },
    { name: t('Demais carteiras'), ...g.other, kind: 'other' },
  ]
  return {
    inUsd: groups.reduce((s, x) => s + x.inUsd, 0),
    outUsd: groups.reduce((s, x) => s + x.outUsd, 0),
    groups,
  }
}

/** Prefixo do dólar: "$" em inglês, "US$" em português e espanhol. */
export const USD = () => (getLang() === 'en' ? '$' : 'US$ ')
const K = () => (getLang() === 'en' ? 'k' : ' mil')
const M = () => (getLang() === 'pt' ? ' mi' : 'M')
export const usd = (v: number, d = 2) =>
  USD() + v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d })
export const brl = (v: number, d = 0) =>
  'R$ ' + v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d })
export const pct = (v: number, d = 0) => (v * 100).toLocaleString(loc(), { maximumFractionDigits: d }) + '%'
export const short = (a: string) => a.slice(0, 4) + '…' + a.slice(-4)
const BI = () => (getLang() === 'en' ? 'B' : getLang() === 'pt' ? ' bi' : ' mil M')
export function usdShort(v: number) {
  if (v >= 1e9) return USD() + (v / 1e9).toLocaleString(loc(), { maximumFractionDigits: 1 }) + BI()
  if (v >= 1e6) return USD() + (v / 1e6).toLocaleString(loc(), { maximumFractionDigits: 1 }) + M()
  if (v >= 1e3) return USD() + (v / 1e3).toLocaleString(loc(), { maximumFractionDigits: 1 }) + K()
  return usd(v, v < 10 ? 2 : 0)
}
export type { TokenReport }

// ---------- Operação: roteiro de compras e vendas de um token por uma carteira ----------
export type OpEvent = { at: string; end?: string; kind: 'buy' | 'sell'; usd: number; amount: number; price: number; realized?: number; count?: number; txs: string[]; via: string }
export type Operation = {
  symbol: string
  name: string
  address: string
  buys: number
  sells: number
  buyUsd: number
  sellUsd: number
  avgBuy: number
  avgSell: number
  realized: number
  unrealized: number | null
  held: number
  heldCost: number
  heldNow: number | null
  /** true quando o saldo foi conferido na carteira; false quando só sabemos pelas negociações */
  verified: boolean
  /** parte que saiu sem ser vendida (transferência, ponte), só quando o saldo foi conferido */
  movedOut: number
  events: OpEvent[]
  undatedBuys: number
  undatedSells: number
  /** quantidades compradas e vendidas no total (CoinGecko) */
  boughtQty: number
  soldQty: number
}

/** bal: saldo real do token na carteira (amount e valor em US$), quando a rede informa saldos. */
export function operation(s: PnlStat, trades: any[] = [], bal?: { amount: number; usd: number } | null): Operation {
  const avgBuy = num(s.average_buy_price_usd)
  const events: OpEvent[] = []
  for (const t of trades) {
    const a = t.attributes ?? t
    if (a.to_token_address === s.address) {
      events.push({ at: a.block_timestamp, kind: 'buy', usd: num(a.volume_in_usd), amount: num(a.to_token_amount), price: num(a.price_to_in_usd), txs: a.tx_hash ? [a.tx_hash] : [], via: a.from_token_address ?? '' })
    } else if (a.from_token_address === s.address) {
      const amount = num(a.from_token_amount)
      const price = num(a.price_from_in_usd)
      events.push({ at: a.block_timestamp, kind: 'sell', usd: num(a.volume_in_usd), amount, price, realized: avgBuy ? (price - avgBuy) * amount : undefined, txs: a.tx_hash ? [a.tx_hash] : [], via: a.to_token_address ?? '' })
    }
  }
  events.sort((x, y) => x.at.localeCompare(y.at))
  const groups = groupEvents(events)
  const traded = Math.max(0, num(s.total_buy_token_amount) - num(s.total_sell_token_amount))
  const verified = bal !== undefined
  const held = verified ? Math.min(traded, bal?.amount ?? 0) : traded
  const heldCost = held * avgBuy
  const unrealized = verified ? (held > 0 ? (bal!.usd * held) / (bal!.amount || 1) - heldCost : 0) : s.unrealized_pnl_usd == null ? null : num(s.unrealized_pnl_usd)
  return {
    symbol: s.symbol,
    name: (s as any).name ?? s.symbol,
    address: s.address,
    buys: s.total_buy_count,
    sells: s.total_sell_count,
    buyUsd: num(s.total_buy_usd),
    sellUsd: num(s.total_sell_usd),
    avgBuy,
    avgSell: num(s.average_sell_price_usd),
    realized: num(s.realized_pnl_usd),
    unrealized,
    held,
    heldCost,
    heldNow: unrealized == null ? null : Math.max(0, heldCost + unrealized),
    verified,
    movedOut: verified ? Math.max(0, traded - held) : 0,
    events: groups,
    undatedBuys: Math.max(0, s.total_buy_count - events.filter((e) => e.kind === 'buy').length),
    undatedSells: Math.max(0, s.total_sell_count - events.filter((e) => e.kind === 'sell').length),
    boughtQty: num(s.total_buy_token_amount),
    soldQty: num(s.total_sell_token_amount),
  }
}

/** Valor com sinal: +US$ 12,30 / −US$ 4,10 */
export function signedUsd(v: number) {
  const a = Math.abs(v)
  // Menos de meio centavo é zero: sem sinal, para não aparecer "+$0.00".
  if (a < 0.005) return usdShort(0)
  return (v < 0 ? '−' : '+') + usdShort(a)
}
/** Quantidade de token legível: 1.234,5 / 0,0012 */
export function qty(v: number) {
  const d = v >= 100 ? 0 : v >= 1 ? 2 : 4
  return v.toLocaleString(loc(), { maximumFractionDigits: d })
}
/** Preço legível com casas suficientes */
export function price(v: number) {
  if (v === 0) return USD() + '0'
  if (v >= 1) return usd(v, 2)
  const d = Math.min(10, Math.max(2, -Math.floor(Math.log10(v)) + 2))
  return USD() + v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d })
}
/** Só a hora (para o fim de um grupo de negociações no mesmo dia). */
export const clock = (iso: string) => new Date(iso).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })
export const when = (iso: string) =>
  new Date(iso).toLocaleString(loc(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', '')

/** Junta negociações seguidas do mesmo tipo no mesmo dia num só ponto do roteiro. */
function groupEvents(ev: OpEvent[]): OpEvent[] {
  const out: OpEvent[] = []
  for (const e of ev) {
    const g = out[out.length - 1]
    if (g && g.kind === e.kind && g.at.slice(0, 10) === e.at.slice(0, 10)) {
      g.count = (g.count ?? 1) + 1
      g.end = e.at
      g.usd += e.usd
      g.price = (g.price * g.amount + e.price * e.amount) / (g.amount + e.amount || 1)
      g.amount += e.amount
      g.txs = [...g.txs, ...e.txs]
      if (e.realized != null) g.realized = (g.realized ?? 0) + e.realized
    } else out.push({ ...e, txs: [...e.txs] })
  }
  return out
}
/** Valor curto sem "US$" para caber em colunas estreitas: 48,4 mil / 394 / 1,66 */
export function amountShort(v: number) {
  const a = Math.abs(v)
  if (a >= 1e12) return (a / 1e12).toLocaleString(loc(), { maximumFractionDigits: 1 }) + (getLang() === 'en' ? 'T' : getLang() === 'pt' ? ' tri' : ' billones')
  if (a >= 1e9) return (a / 1e9).toLocaleString(loc(), { maximumFractionDigits: a >= 1e11 ? 0 : 2 }) + BI()
  if (a >= 1e6) return (a / 1e6).toLocaleString(loc(), { maximumFractionDigits: 1 }) + M()
  if (a >= 1e3) return (a / 1e3).toLocaleString(loc(), { maximumFractionDigits: 1 }) + K()
  return a.toLocaleString(loc(), { maximumFractionDigits: a < 10 ? 2 : 0 })
}

/**
 * Reação do preço depois de um momento (uma notícia): fechamento da vela que contém o momento
 * contra o de 24 h depois. Usa as velas horárias quando cobrem, senão as diárias. null sem dados.
 */
export function reactionAfter(at: number, hourly: [number, number, number, number, number, number][] | undefined, daily: [number, number, number, number, number, number][] | undefined, hours = 24): number | null {
  const end = at + hours * 3600_000
  if (end > Date.now()) return null
  const pick = (cs: [number, number, number, number, number, number][] | undefined, ms: number) => {
    if (!cs?.length || cs[0][0] * 1000 > ms) return null
    let c = null as null | number
    for (const x of cs) if (x[0] * 1000 <= ms) c = x[4]
    return c
  }
  const useH = !!hourly?.length && hourly[0][0] * 1000 <= at
  const a = pick(useH ? hourly : daily, at)
  const b = pick(useH ? hourly : daily, end)
  return a && b ? b / a - 1 : null
}

/** Ticker com um único "$" (alguns tokens já trazem o "$" no símbolo, como $WIF). */
export const tick = (s: string) => '$' + s.replace(/^\$+/, '').toUpperCase()

/**
 * Resultado em aberto: comprou, nunca vendeu e os tokens já não estão na carteira (foram para outra carteira ou
 * queimados). Sem venda não há resultado para contar; mostrar "ganhou $0" seria inventar.
 */
export const unknownResult = (o: Operation) => o.verified && o.sellUsd < 0.01 && o.held <= 0 && o.movedOut * o.avgBuy >= 1
