import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import snapshotJson from '../data/snapshot.json'
import type { Candle, CoinFacts, PoolRow, CoinLinks, PnlStat, Snapshot, TokenMarket, TokenReport, Trade, WalletData } from './types'
import solanaCoins from '../data/solana-coins.json'
import { t } from './i18n'
import { devMoves } from './analysis'
import { noteOpened } from './stats'

/** O SOL nativo aparece com o endereço do programa do sistema; a CoinGecko só conhece o SOL embrulhado (wSOL). */
const NATIVE_SOL = '11111111111111111111111111111111'
const mintOf = (a: string) => (a === NATIVE_SOL ? 'So11111111111111111111111111111111111111112' : a)

export const snapshot = snapshotJson as unknown as Snapshot
const PROXY = process.env.EXPO_PUBLIC_PROXY_URL
const APP_TOKEN = process.env.EXPO_PUBLIC_APP_TOKEN

/** Carteira de exemplo inicial: uma carteira pública ativa na Solana (negocia memecoins). */
export const EXAMPLE_WALLET = '4DKqZuLPUjVZoYEZFPwqQHasMaMqbWuj5773xcZuf8kx'
export const NETWORK_NAME: Record<string, string> = { solana: 'Solana', ronin: 'Ronin' }
export const networkOf = (address: string) => (address.startsWith('0x') ? 'ronin' : 'solana')
/** Endereço especial: todas as carteiras do dossiê juntas. */
export const ALL = 'all'
export const FEATURED_TOKEN = '8Auskoch2HBKTqtqpSqLxRMPkHhUDtwgjqzGRsStpump'

export const isLive = !!PROXY

/** Endereço válido de carteira ou token (Solana base58 ou EVM 0x). Barra qualquer outra coisa antes de montar a URL. */
export const isAddress = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) || /^0x[0-9a-fA-F]{40}$/.test(a)
function assertAddress(...a: string[]) {
  if (!a.every((x) => typeof x === 'string' && isAddress(x))) throw new Error(t('Endereço inválido.'))
}

export async function cg<T>(path: string): Promise<T> {
  if (path.includes('..') || path.includes('#')) throw new Error(t('Endereço inválido.'))
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 12000)
  const r = await fetch(`${PROXY}/cg${path}`, { headers: APP_TOKEN ? { 'x-app-token': APP_TOKEN } : {}, signal: ctl.signal }).finally(() => clearTimeout(timer))
  if (!r.ok)
    throw new Error(
      r.status === 404
        ? t('A CoinGecko não encontrou isso na rede. Confira se o endereço está completo e certo.')
        : r.status === 429
          ? t('Muita gente consultando agora. Tente de novo em alguns segundos.')
          : t('A CoinGecko não respondeu ({n}). Tente de novo em instantes.', { n: r.status }),
    )
  return (await r.json()) as T
}

/** Negociações datadas da carteira (a CoinGecko guarda cerca de 7 dias). */
async function walletTrades(net: string, address: string): Promise<any[]> {
  const out: any[] = []
  let cursor: string | null = null
  for (let i = 0; i < 3; i++) {
    const r: any = await cg<any>(`/onchain/networks/${net}/wallets/${address}/trades${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`).catch(() => null)
    if (!r) break
    out.push(...(r.data ?? []))
    cursor = r.meta?.next_cursor ?? null
    if (!cursor) break
  }
  return out
}

/** Vendas deste token feitas por algumas carteiras (as maiores donas), dos negócios que a CoinGecko guarda (cerca de 7 dias). */
export type HolderSell = { ts: number; usd: number; wallet: string; rank: number }
export async function holderSells(token: string, wallets: { address: string; rank: number }[]): Promise<HolderSell[]> {
  const all = await Promise.all(
    wallets.map((w) =>
      cg<any>(`/onchain/networks/solana/wallets/${w.address}/trades`)
        .then((r) => devMoves(r?.data ?? [], token).filter((m) => m.kind === 'sell' && m.usd > 0).map((m) => ({ ts: Date.parse(m.ts) / 1000, usd: m.usd, wallet: w.address, rank: w.rank })))
        .catch(() => [] as HolderSell[]),
    ),
  )
  return all.flat().sort((a, b) => a.ts - b.ts)
}

export async function loadWallet(address: string): Promise<WalletData> {
  assertAddress(address)
  if (isLive) {
    const net = networkOf(address)
    const [bal, pnl] = await Promise.all([
      net === 'solana' ? cg<any>(`/onchain/wallets/${address}/balances?networks=solana`).catch(() => null) : Promise.resolve(null),
      cg<any>(`/onchain/wallets/${address}/pnl?networks=${net}`).catch(() => null),
    ])
    // Ícones: a lista de saldos não traz imagem; a ficha de vários tokens de uma vez traz (até 30 por chamada).
    const bals: any[] = bal?.data?.attributes?.balances ?? []
    const top = bals.filter((b) => isAddress(b.address)).sort((a, b) => parseFloat(b.value_usd ?? '0') - parseFloat(a.value_usd ?? '0')).slice(0, 30)
    const [trades, multi] = await Promise.all([
      walletTrades(net, address),
      top.length ? cg<any>(`/onchain/networks/${net}/tokens/multi/${[...new Set(top.map((b) => mintOf(b.address)))].join(',')}`).catch(() => null) : Promise.resolve(null),
    ])
    const img = new Map<string, string>((multi?.data ?? []).map((x: any) => [x.attributes?.address, x.attributes?.image_url]).filter((x: any) => typeof x[1] === 'string' && x[1].startsWith('https://')))
    for (const b of bals) if (img.has(mintOf(b.address))) b.img = img.get(mintOf(b.address))
    if (!bal && !pnl) {
      if (snapshot.wallets[address]) return snapshot.wallets[address]
      throw new Error(t('Não consegui ler esta carteira agora. Tente de novo em instantes.'))
    }
    return { network: net, wallet_address: address, total_value_usd: 0, balances: [], ...(bal?.data?.attributes ?? {}), pnl: pnl?.data?.attributes, trades }
  }
  const w = snapshot.wallets[address]
  if (!w) throw new Error(t('Modo demonstração: só as carteiras de exemplo estão disponíveis.'))
  return w
}

const SOL_MAP = solanaCoins as Record<string, string>
/** Endereço na Solana → id da moeda na CoinGecko. */
const COIN_OF: Record<string, string> = Object.fromEntries(Object.entries(SOL_MAP).map(([id, a]) => [a, id]))

export type SearchHit = { id: string; name: string; symbol: string; thumb?: string; rank?: number; address: string; via?: string }

/** Moeda grande de outra rede que apareceu na busca: dados da CoinGecko e como ela circula na Solana. */
export type Origin = { id: string; name: string; symbol: string; thumb?: string; rank?: number; price?: number; mcap?: number; change24?: number; bridged: number }

/** Busca tokens listados na CoinGecko que existem na Solana. */
export async function searchTokens(q: string): Promise<{ hits: SearchHit[]; origin?: Origin }> {
  if (!isLive) {
    const t = q.toLowerCase()
    return {
      hits: Object.entries(snapshot.tokens)
        .filter(([, r]) => r.info?.symbol?.toLowerCase().includes(t) || r.info?.name?.toLowerCase().includes(t))
        .map(([address, r]) => ({ id: address, name: r.info?.name ?? '', symbol: r.info?.symbol ?? '', address })),
    }
  }
  const r = await cg<any>(`/search?query=${encodeURIComponent(q)}`)
  const coins: any[] = r.coins ?? []
  // Moedas que não vivem na Solana (BTC, ETH) aparecem pelas versões que circulam nela.
  const bridged: SearchHit[] = coins
    .filter((c) => BRIDGED[c.id])
    .flatMap((c) => BRIDGED[c.id].map(([id, name, symbol]) => ({ id, name, symbol, thumb: c.thumb, address: SOL_MAP[id], via: c.name as string })))
    .filter((h) => h.address)
  const seen = new Set(bridged.map((h) => h.id))
  const hits = [
    ...bridged,
    ...coins
      .filter((c) => SOL_MAP[c.id] && !seen.has(c.id))
      .map((c) => ({ id: c.id, name: c.name, symbol: String(c.symbol).toUpperCase(), thumb: c.thumb, rank: c.market_cap_rank ?? undefined, address: SOL_MAP[c.id] })),
  ].slice(0, 12)

  // A moeda mais conhecida da busca, se não for da Solana: mostra o preço dela na CoinGecko.
  const top = coins.slice(0, 3).find((c) => !SOL_MAP[c.id] && c.market_cap_rank && c.market_cap_rank <= 300 && /^[a-z0-9-]{1,60}$/.test(c.id))
  let origin: Origin | undefined
  if (top) {
    const p = await cg<any>(`/simple/price?ids=${top.id}&vs_currencies=usd&include_market_cap=true&include_24hr_change=true`).catch(() => null)
    const v = p?.[top.id]
    origin = {
      id: top.id,
      name: top.name,
      symbol: String(top.symbol).toUpperCase(),
      thumb: top.thumb,
      rank: top.market_cap_rank,
      price: v?.usd,
      mcap: v?.usd_market_cap,
      change24: v?.usd_24h_change,
      bridged: bridged.filter((h) => h.via === top.name).length,
    }
  }
  return { hits, origin }
}

/** Versões na Solana de moedas de outras redes (id da CoinGecko, nome, símbolo). */
const BRIDGED: Record<string, [string, string, string][]> = {
  bitcoin: [
    ['coinbase-wrapped-btc', 'Coinbase Wrapped BTC', 'CBBTC'],
    ['wrapped-btc-wormhole', 'Wrapped BTC (Wormhole)', 'WBTC'],
  ],
  ethereum: [['ethereum-wormhole', 'Ether (Wormhole)', 'WETH']],
}

const compact = (x: any): Trade => {
  const a = x.attributes ?? x
  return [a.block_number, a.block_timestamp, a.kind, Math.round(parseFloat(a.volume_in_usd || '0') * 100) / 100, a.tx_from_address]
}

/** Pagina um endpoint de negociações pelo cursor da CoinGecko. */
async function pagedTrades(path: string, pages: number): Promise<Trade[] & { complete?: boolean }> {
  const out: Trade[] & { complete?: boolean } = []
  let cursor: string | null = null
  for (let i = 0; i < pages; i++) {
    const sep = path.includes('?') ? '&' : '?'
    const r: any = await cg<any>(path + (cursor ? `${sep}cursor=${encodeURIComponent(cursor)}` : '')).catch(() => null)
    if (!r) break
    out.push(...(r.data ?? []).map(compact))
    cursor = r.meta?.next_cursor ?? null
    if (!cursor) {
      out.complete = true
      break
    }
  }
  const sorted: Trade[] & { complete?: boolean } = out.sort((x, y) => x[0] - y[0] || x[1].localeCompare(y[1]))
  sorted.complete = out.complete
  return sorted
}

/** Links do projeto na ficha da CoinGecko: só https, sem vazios. */
const https = (u: unknown) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]{4,300}$/.test(u.trim()) ? u.trim() : null)
function linksOf(l: any): CoinLinks {
  const list = (a: unknown) => (Array.isArray(a) ? a.map(https).filter((x): x is string => !!x) : [])
  const handle = (h: unknown) => (typeof h === 'string' && /^[A-Za-z0-9_]{1,32}$/.test(h) ? h : null)
  return { home: list(l?.homepage).slice(0, 2), whitepaper: https(l?.whitepaper), x: handle(l?.twitter_screen_name), telegram: handle(l?.telegram_channel_identifier), chat: list(l?.chat_url).slice(0, 2), github: list(l?.repos_url?.github).slice(0, 2) }
}

export async function loadToken(address: string): Promise<TokenReport> {
  assertAddress(address)
  // Sempre ao vivo; a foto guardada no app só serve sem servidor ou quando a leitura falha.
  if (!isLive) {
    if (snapshot.tokens[address]) return snapshot.tokens[address]
    throw new Error(t('Modo demonstração: só os tokens de exemplo estão disponíveis.'))
  }
  try {
    return await loadTokenLive(address)
  } catch (e) {
    if (snapshot.tokens[address]) return snapshot.tokens[address]
    throw e
  }
}

async function loadTokenLive(address: string): Promise<TokenReport> {
  const base = `/onchain/networks/solana/tokens/${address}`
  const [info, holders, pools] = await Promise.all([
    cg<any>(base + '/info'),
    cg<any>(base + '/top_holders?holders=20').catch(() => null),
    cg<any>(base + '/pools?page=1').catch(() => null),
  ])
  // Só as pools do próprio token (a lista também traz pools de outros tokens negociados contra ele).
  const own = `solana_${address}`
  const poolRows = (pools?.data ?? [])
    .filter((p: any) => p.relationships?.base_token?.data?.id === own || p.relationships?.quote_token?.data?.id === own)
    .map((p: any) => ({
      address: p.attributes.address,
      name: p.attributes.name,
      dex: p.relationships.dex.data.id,
      reserveUsd: parseFloat(p.attributes.reserve_in_usd || '0'),
      createdAt: p.attributes.pool_created_at,
      volume24h: parseFloat(p.attributes.volume_usd?.h24 || '0'),
      tx: p.attributes.transactions?.h24 ?? {},
    }))
    // Pools de mentira: reserva enorme e quase nenhum negócio (ex.: "MONERO / USDC" com bilhões parados).
    // Uma pool de verdade com mais de US$ 1 mi gira pelo menos 0,5% da reserva por dia.
    .filter((p: PoolRow) => !(p.reserveUsd > 1e6 && p.volume24h < p.reserveUsd * 0.005))
  const attrs = info.data.attributes
  const isPump = address.endsWith('pump') || !!attrs.launchpad_details
  const curve = isPump ? poolRows.find((p: any) => p.dex === 'pump-fun' && (pools?.data ?? []).some((x: any) => x.attributes.address === p.address && x.relationships?.base_token?.data?.id === own)) : undefined
  const dev = attrs.developer_address as string | undefined
  // Velas diárias da maior pool (30 dias) e, se a moeda estiver listada, a ficha dela na CoinGecko.
  const main = [...poolRows].sort((a: any, b: any) => b.reserveUsd - a.reserveUsd)[0]
  const coinId: string | undefined = COIN_OF[address] ?? (typeof attrs.coingecko_coin_id === 'string' && /^[a-z0-9-]{1,80}$/.test(attrs.coingecko_coin_id) ? attrs.coingecko_coin_id : undefined)
  const young = main && Date.now() - Date.parse(main.createdAt) < 4 * 86400_000
  const [ohlcv, coin, hourRaw, multi, chart, lev] = await Promise.all([
    main ? cg<any>(`/onchain/networks/solana/pools/${main.address}/ohlcv/day?limit=31&currency=usd&token=${address}`).catch(() => null) : Promise.resolve(null),
    coinId ? cg<any>(`/coins/${coinId}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`).catch(() => null) : Promise.resolve(null),
    // Pool com poucos dias: uma vela por dia não mostra nada, então lê velas de 15 min (até 2 dias) ou de 1 hora.
    // Também alimenta o gráfico de cotação (24 h e 7 dias).
    main
      ? cg<any>(
          young && Date.now() - Date.parse(main.createdAt) < 2 * 86400_000
            ? `/onchain/networks/solana/pools/${main.address}/ohlcv/minute?aggregate=15&limit=192&currency=usd&token=${address}`
            : `/onchain/networks/solana/pools/${main.address}/ohlcv/hour?limit=168&currency=usd&token=${address}`,
        ).catch(() => null)
      : Promise.resolve(null),
    cg<any>(`/onchain/networks/solana/tokens/multi/${address}`).catch(() => null),
    // Histórico de valor de mercado ÷ preço = tokens em circulação dia a dia (ritmo de emissão).
    coinId ? cg<any>(`/coins/${coinId}/market_chart?vs_currency=usd&days=90&interval=daily`).catch(() => null) : Promise.resolve(null),
    // Alavancagem (perpétuos): o servidor resume as listas de derivativos da CoinGecko.
    coinId && /^[A-Za-z0-9]{1,20}$/.test((attrs.symbol ?? '').replace(/^\$/, ''))
      ? fetch(`${PROXY}/leverage?coin=${coinId}&sym=${(attrs.symbol ?? '').replace(/^\$/, '')}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : Promise.resolve(null),
  ])
  const toCandles = (x: any): Candle[] => (x?.data?.attributes?.ohlcv_list ?? []).map((c: number[]) => [c[0], c[1], c[2], c[3], c[4], c[5]] as Candle).sort((a: Candle, b: Candle) => a[0] - b[0])
  const ma = multi?.data?.[0]?.attributes
  const num = (v: any) => (v == null || v === '' ? null : parseFloat(v))
  const tx = poolRows.reduce((s: any, p: any) => ({ trades: s.trades + (p.tx.buys ?? 0) + (p.tx.sells ?? 0), traders: s.traders + (p.tx.unique_traders ?? 0), buyers: s.buyers + (p.tx.buyers ?? 0), sellers: s.sellers + (p.tx.sellers ?? 0) }), { trades: 0, traders: 0, buyers: 0, sellers: 0 })
  const market: TokenMarket | null = ma
    ? { price: num(ma.price_usd) ?? 0, supply: num(ma.normalized_total_supply) ?? 0, mcap: num(ma.market_cap_usd), fdv: num(ma.fdv_usd), vol24: poolRows.reduce((s: number, p: any) => s + p.volume24h, 0), trades24: tx.trades, traders24: tx.traders, buyers24: tx.buyers, sellers24: tx.sellers }
    : null
  const candles = toCandles(ohlcv)
  const hourly = toCandles(hourRaw)
  const md = coin?.market_data
  /** Tokens em circulação há 30 e 90 dias (valor de mercado ÷ preço do dia). */
  const circAgo = (c: any) => {
    const p: number[][] = c?.prices ?? []
    const m: number[][] = c?.market_caps ?? []
    const circ = p.map((x, i) => (x?.[1] && m[i]?.[1] ? m[i][1] / x[1] : 0)).filter((x) => x > 0)
    if (circ.length < 31) return null
    return { d30: circ[circ.length - 31], d90: circ.length >= 85 ? circ[0] : null, days: circ.length - 1 }
  }
  const coinFacts: CoinFacts | null = coin
    ? { id: coinId, rank: coin.market_cap_rank ?? null, high24: md?.high_24h?.usd ?? null, low24: md?.low_24h?.usd ?? null, ath: md?.ath?.usd ?? null, athDate: md?.ath_date?.usd ?? null, athChange: md?.ath_change_percentage?.usd ?? null, atl: md?.atl?.usd ?? null, atlDate: md?.atl_date?.usd ?? null, price: md?.current_price?.usd ?? null, mcap: md?.market_cap?.usd ?? null, categories: (coin.categories ?? []).filter(Boolean).slice(0, 3), circ: md?.circulating_supply ?? null, total: md?.total_supply ?? null, max: md?.max_supply ?? null, maxInfinite: md?.max_supply_infinite === true, circAgo: circAgo(chart), links: linksOf(coin.links), desc: typeof coin.description?.en === 'string' ? coin.description.en.slice(0, 2000) : null }
    : null
  const [curveTrades, recent, devRaw] = await Promise.all([
    curve ? pagedTrades(`/onchain/networks/solana/pools/${curve.address}/trades`, 20) : Promise.resolve([] as Trade[] & { complete?: boolean }),
    // Depois de graduar, os negócios estão nas pools novas: lê também os recentes do token.
    curve && !attrs.launchpad_details?.completed && !poolRows.some((p: any) => p.dex !== 'pump-fun') ? Promise.resolve([] as Trade[]) : pagedTrades(`${base}/trades`, 3),
    dev ? cg<any>(`/onchain/networks/solana/wallets/${dev}/trades`).then((r) => r.data ?? []).catch(() => []) : Promise.resolve([]),
  ])
  // A lista do token pode repetir negócios da curva: tira os repetidos.
  const tkey = (x: Trade) => `${x[0]}:${x[4]}:${x[2]}:${Math.round(x[3] * 100)}`
  const curveKeys = new Set(curveTrades.map(tkey))
  noteOpened(address).catch(() => {})
  return {
    info: attrs,
    holders: holders?.data?.attributes?.holders ?? [],
    pools: poolRows.map(({ tx, ...p }: any) => p),
    // Só afirma o lançamento (bloco 0) quando leu a curva inteira; senão, trata como negociações recentes.
    swapTrades: curveTrades.complete ? recent.filter((x) => !curveKeys.has(tkey(x))) : [...recent.filter((x) => !curveKeys.has(tkey(x))), ...curveTrades],
    curveTrades: curveTrades.complete ? curveTrades : [],
    curveTradeCount: curveTrades.length,
    curvePool: curve?.address ?? null,
    devTrades: devRaw,
    liqEvents: [],
    scope: curve && curveTrades.complete ? 'launch' : curve ? 'recent' : '24h',
    candles,
    hourly: hourly.length ? hourly : undefined,
    market,
    mainPool: main ? { name: main.name, dex: main.dex, address: main.address } : null,
    coin: coinFacts,
    leverage: lev && typeof lev.oi === 'number' ? lev : null,
  }
}

/** Uma troca feita pela carteira: deu `amountIn` de `tokenIn` e recebeu `amountOut` de `tokenOut`. */
export type FeedItem = { id: string; ts: string; usd: number; tokenIn: string; tokenOut: string; amountIn: number; amountOut: number; dex: string; tx: string }

const symbols = new Map<string, string>([['solana:11111111111111111111111111111111', 'SOL']])
/** Símbolos dos tokens (com cache), para o feed mostrar nomes em vez de endereços. */
export async function resolveSymbols(net: string, addrs: string[]) {
  const miss = [...new Set(addrs)].filter((a) => isAddress(a) && a !== NATIVE_SOL && !symbols.has(`${net}:${a}`)).slice(0, 30)
  if (!miss.length || !isLive) return
  const r: any = await cg<any>(`/onchain/networks/${net}/tokens/multi/${miss.join(',')}`).catch(() => null)
  for (const x of r?.data ?? []) symbols.set(`${net}:${x.attributes.address}`, x.attributes.symbol)
}
/** Endereços verdadeiros dos nomes que golpistas mais copiam. */
export const REAL_MINT: Record<string, string> = {
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  SOL: 'So11111111111111111111111111111111111111112',
  WSOL: 'So11111111111111111111111111111111111111112',
  USD1: 'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB',
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
}
/** Símbolo como veio da CoinGecko. */
export const rawSymbolOf = (net: string, a: string) => symbols.get(`${net}:${a}`) ?? a.slice(0, 4) + '…'
/** Símbolo para mostrar: um "USDC" que não é o USDC verdadeiro ganha o endereço ao lado, para não enganar. */
export const symbolOf = (net: string, a: string) => {
  const s = rawSymbolOf(net, a)
  const real = REAL_MINT[s.toUpperCase()]
  return real && real !== a && a !== '11111111111111111111111111111111' ? `${s} (${a.slice(0, 4)}…${a.slice(-4)})` : s
}

/** Negociações mais recentes de uma carteira (primeira página, as mais novas primeiro). */
export async function walletFeed(address: string): Promise<FeedItem[]> {
  assertAddress(address)
  const net = networkOf(address)
  const raw = isLive ? await cg<any>(`/onchain/networks/${net}/wallets/${address}/trades`).then((r) => r?.data ?? []) : snapshot.wallets[address]?.trades ?? []
  const items: FeedItem[] = raw.map((x: any) => {
    const a = x.attributes
    return {
      id: x.id,
      ts: a.block_timestamp,
      usd: parseFloat(a.volume_in_usd) || 0,
      tokenIn: a.from_token_address,
      tokenOut: a.to_token_address,
      amountIn: parseFloat(a.from_token_amount) || 0,
      amountOut: parseFloat(a.to_token_amount) || 0,
      dex: a.pool_dex ?? '',
      tx: a.tx_hash,
    }
  })
  items.sort((x, y) => Date.parse(y.ts) - Date.parse(x.ts))
  await resolveSymbols(net, items.flatMap((i) => [i.tokenIn, i.tokenOut]))
  return items
}

export type WalletInToken = {
  wallet: string
  stat: PnlStat | null
  trades: Trade[]
  holder: { rank: number; percentage: string } | null
  /** A carteira inteira (todos os tokens), quando a CoinGecko tem o PnL dela. */
  overall: { realized: number; unrealized: number; tokens: number } | null
}

/** O que uma carteira fez dentro de um token: resultado (PnL), negociações e posição entre os maiores. */
export async function loadWalletInToken(wallet: string, token: string, report: TokenReport): Promise<WalletInToken> {
  assertAddress(wallet, token)
  const fromReport = [...report.curveTrades, ...report.swapTrades].filter((x) => x[4] === wallet)
  let stat: PnlStat | null = null
  let overall: WalletInToken['overall'] = null
  let walletTrades: Trade[] = []
  if (isLive) {
    const [pnl, tr] = await Promise.all([
      cg<any>(`/onchain/wallets/${wallet}/pnl?networks=solana`).catch(() => null),
      cg<any>(`/onchain/networks/solana/wallets/${wallet}/trades`).catch(() => null),
    ])
    stat = (pnl?.data?.attributes?.token_stats ?? []).find((s: PnlStat) => s.address === token) ?? null
    const pa = pnl?.data?.attributes
    if (pa) overall = { realized: parseFloat(pa.total_realized_pnl_usd || '0') || 0, unrealized: parseFloat(pa.total_unrealized_pnl_usd || '0') || 0, tokens: Number(pa.total_tokens) || 0 }
    walletTrades = (tr?.data ?? [])
      .filter((x: any) => x.attributes.from_token_address === token || x.attributes.to_token_address === token)
      .map((x: any) => {
        const c = compact(x)
        c[2] = x.attributes.to_token_address === token ? 'buy' : 'sell'
        return c
      })
  }
  const seen = new Set<string>()
  const trades = [...fromReport, ...walletTrades]
    .filter((x) => {
      const k = `${x[0]}-${x[2]}-${x[3]}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .sort((x, y) => x[0] - y[0])
  const h = report.holders.find((x) => x.address === wallet)
  return { wallet, stat, trades, holder: h ? { rank: h.rank, percentage: String(h.percentage) } : null, overall }
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true })
  useEffect(() => {
    let alive = true
    set((s) => ({ ...s, loading: true, error: undefined }))
    fn()
      .then((data) => alive && set({ data, loading: false }))
      .catch((e) => alive && set({ error: String(e?.message ?? e), loading: false }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

const Ctx = createContext<{ address: string; setAddress: (a: string) => void }>({ address: EXAMPLE_WALLET, setAddress: () => {} })
export const useWalletAddress = () => useContext(Ctx)
export function WalletAddressProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string>(ALL)
  const v = useMemo(() => ({ address, setAddress }), [address])
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

export const solBrlPerUsd = snapshot.fx.solana.brl / snapshot.fx.solana.usd

/**
 * Os negócios lidos de um token num período, sem buracos: se a leitura não cobre o período inteiro
 * (ou tem um vão entre o fim da curva e os negócios recentes), fica só com o trecho contínuo mais novo
 * e diz quantas horas ele cobre.
 */
export function tradeWindow(r: TokenReport, days: number): { trades: Trade[]; covers: boolean; spanH: number | null; oldest: number | null } {
  const since = Date.now() - days * 86400_000
  const ts = (x: Trade) => Date.parse(x[1])
  const curveEnd = r.curveTrades.length ? Math.max(...r.curveTrades.map(ts)) : null
  const swapOldest = r.swapTrades.length ? Math.min(...r.swapTrades.map(ts)) : null
  // Lançamento lido inteiro e os negócios recentes começam logo depois da curva (até 10 min de folga).
  const continuous = r.scope === 'launch' && (swapOldest == null || (curveEnd != null && swapOldest <= curveEnd + 600_000))
  const all = continuous ? [...r.curveTrades, ...r.swapTrades] : r.swapTrades.length ? r.swapTrades : r.curveTrades
  const oldest = all.length ? Math.min(...all.map(ts)) : null
  const covers = continuous || (oldest != null && oldest <= since)
  const trades = all.filter((x) => ts(x) >= since)
  const spanH = !covers && oldest != null ? Math.max(1, Math.round((Date.now() - oldest) / 3600_000)) : null
  return { trades, covers, spanH, oldest }
}

/** Notícia da CoinGecko sobre uma moeda (agregada de sites de notícia). */
export type News = { title: string; url: string; source: string; author: string; at: number; related: number; ad: boolean }
const newsCache = new Map<string, Promise<News[]>>()
/** Duas páginas (≈ 20 notícias, cerca de 2 meses num token conhecido). */
export function loadNews(coinId: string): Promise<News[]> {
  if (!/^[a-z0-9-]{1,80}$/.test(coinId)) return Promise.resolve([])
  let p = newsCache.get(coinId)
  if (!p) {
    const page = (n: number) => cg<any[]>(`/news?coin_id=${coinId}${n > 1 ? `&page=${n}` : ''}`).catch(() => [])
    p = Promise.all([page(1), page(2)]).then(([a, b]) => {
      const seen = new Set<string>()
      return [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]
        .filter((x) => x && typeof x.title === 'string' && typeof x.url === 'string' && x.url.startsWith('https://') && !seen.has(x.url) && seen.add(x.url))
        .map((x) => ({
          title: x.title.slice(0, 200),
          url: x.url,
          source: String(x.source_name ?? '').slice(0, 40),
          author: String(x.author ?? '').slice(0, 40),
          at: Date.parse(x.posted_at) || 0,
          related: Array.isArray(x.related_coin_ids) ? x.related_coin_ids.length : 1,
          ad: /advertorial|sponsored|press release|partner/i.test(`${x.author} ${x.title}`),
        }))
        .sort((a, b) => b.at - a.at)
    })
    newsCache.set(coinId, p)
    p.then((x) => !x.length && newsCache.delete(coinId))
  }
  return p
}

/** O que o criador de um token fez com ele (compras e vendas na carteira de quem criou). */
export type CreatorNews = { token: string; dev: string; moves: { kind: 'buy' | 'sell'; usd: number; ts: string }[] }
export async function creatorMoves(token: string): Promise<CreatorNews | null> {
  if (!isAddress(token) || token.startsWith('0x')) return null
  const info = await cg<any>(`/onchain/networks/solana/tokens/${token}/info`).catch(() => null)
  const dev: unknown = info?.data?.attributes?.developer_address
  if (typeof dev !== 'string' || !isAddress(dev)) return null
  const raw = await cg<any>(`/onchain/networks/solana/wallets/${dev}/trades`).then((r) => r?.data ?? []).catch(() => [])
  return { token, dev, moves: devMoves(raw, token).map(({ kind, usd, ts }) => ({ kind, usd, ts })) }
}

/** Um evento do livro da carteira, visto pelo dono: [segundos, tipo, origem, SOL que entrou(+)/saiu(−), taxa em SOL, tokens [mint, quantidade ±], outra parte]. */
export type BookEvent = [number, 'swap' | 'receive' | 'send' | 'burn' | 'nft' | 'other', string, number, number, [string, number][], string, string?]
export type WalletBookData = { events: BookEvent[]; more: boolean; solDaily: [number, number][]; names: Record<string, string>; keptSince: number | null; kept: number }

/**
 * O livro guardado no aparelho: a Helius e a CoinGecko só mostram o período recente, então cada leitura
 * se junta às anteriores (pela assinatura da transação) e o livro cresce em vez de perder as páginas antigas.
 * Fica só neste celular. Até 5.000 transações por carteira.
 */
const BOOK_KEY = (a: string) => `papertrail.book.v1:${a}`
type Kept = { events: BookEvent[]; names: Record<string, string>; since: number }
async function keptBook(a: string): Promise<Kept | null> {
  try {
    const raw = await AsyncStorage.getItem(BOOK_KEY(a))
    return raw ? (JSON.parse(raw) as Kept) : null
  } catch {
    return null
  }
}
export async function forgetBooks() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('papertrail.book.v1:'))
  if (keys.length) await AsyncStorage.multiRemove(keys)
}

/** Histórico traduzido da carteira (até 300 transações, pela Helius no servidor) + preço diário do SOL na CoinGecko. */
export async function loadBook(address: string): Promise<WalletBookData | null> {
  assertAddress(address)
  if (!isLive || networkOf(address) !== 'solana') return null
  const [b, chart] = await Promise.all([
    fetch(`${PROXY}/book?a=${address}`, { headers: APP_TOKEN ? { 'x-app-token': APP_TOKEN } : {} }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    cg<any>('/coins/solana/market_chart?vs_currency=usd&days=180&interval=daily').catch(() => null),
  ])
  const old = await keptBook(address)
  if (!b?.events && !old) return null
  const fresh = (b?.events ?? []) as BookEvent[]
  const seen = new Set(fresh.map((e) => e[7]).filter(Boolean))
  // Junta o que já estava guardado (e a rede não mostra mais) com a leitura nova.
  const events = [...fresh, ...(old?.events ?? []).filter((e) => !e[7] || !seen.has(e[7]))].sort((x, y) => y[0] - x[0]).slice(0, 5000)
  const names: Record<string, string> = { ...(old?.names ?? {}), ...(b?.symbols && typeof b.symbols === 'object' ? b.symbols : {}) }
  const since = old?.since ?? Date.now()
  if (fresh.length) AsyncStorage.setItem(BOOK_KEY(address), JSON.stringify({ events: events.filter((e) => e[7]), names, since })).catch(() => {})
  const freshOldest = fresh.length ? Math.min(...fresh.map((e) => e[0])) : Infinity
  const kept = events.filter((e) => e[0] < freshOldest).length
  for (const [m, sym] of Object.entries(names)) if (typeof sym === 'string' && !symbols.has(`solana:${m}`)) symbols.set(`solana:${m}`, sym)
  await resolveSymbols('solana', events.flatMap((e) => e[5].map((x) => x[0])))
  return { events, more: !!b?.more && !kept, solDaily: chart?.prices ?? [], names, keptSince: old ? since : null, kept }
}

/** Mini gráficos de 7 dias (fechamentos de 4 em 4 h) para o fundo das linhas de token. Guardados na memória da sessão. */
const sparkMem = new Map<string, number[]>()
export function useSparks(mints: string[]): Record<string, number[]> {
  const want = [...new Set(mints.filter((m) => m && !m.startsWith('0x')).map(mintOf))]
  const key = want.join(',')
  const [, bump] = useState(0)
  useEffect(() => {
    if (!PROXY) return
    const miss = want.filter((m) => !sparkMem.has(m))
    if (!miss.length) return
    let live = true
    const chunks: string[][] = []
    for (let i = 0; i < miss.length; i += 12) chunks.push(miss.slice(i, i + 12))
    Promise.all(
      chunks.map((c) =>
        fetch(`${PROXY}/spark?t=${c.join(',')}`, { headers: APP_TOKEN ? { 'x-app-token': APP_TOKEN } : {} })
          .then((r) => (r.ok ? r.json() : {}))
          .then((d: Record<string, number[]>) => { for (const m of c) sparkMem.set(m, Array.isArray(d?.[m]) ? d[m] : []) })
          .catch(() => {}),
      ),
    ).then(() => live && bump((n) => n + 1))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const out: Record<string, number[]> = {}
  for (const m of mints) { const v = sparkMem.get(mintOf(m)); if (v?.length) out[m] = v }
  return out
}

/** Primeira entrada de um token na carteira, lida na blockchain: data, quantidade, compra ou recebimento e valor do dia. */
export type Entry = { at: number; amount: number; kind: 'buy' | 'receive'; usd: number | null; paidSol: number | null; paidUsd: number | null; sig: string; partial: boolean }
const ENTRIES: Record<string, Entry | null> = {}
export function useEntry(wallet: string, mint: string, on: boolean) {
  const k = wallet + mint
  const [v, setV] = useState<{ e: Entry | null; done: boolean }>(() => (k in ENTRIES ? { e: ENTRIES[k], done: true } : { e: null, done: false }))
  useEffect(() => {
    if (!on) return
    if (k in ENTRIES) { setV({ e: ENTRIES[k], done: true }); return }
    let live = true
    setV({ e: null, done: false })
    fetch(`${PROXY}/entry?w=${encodeURIComponent(wallet)}&m=${encodeURIComponent(mint)}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((e: Entry | null) => { ENTRIES[k] = e; if (live) setV({ e, done: true }) })
    return () => { live = false }
  }, [k, on])
  return v
}
