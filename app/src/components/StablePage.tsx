/**
 * Página especial de stablecoin: a leitura que importa para um dólar digital, não para uma aposta.
 * Paridade agora e nos últimos 90 dias, quanto foi emitido ou queimado (a demanda), quanto custa sair na Solana,
 * quem segura a oferta, o que o emissor pode fazer e como ela se compara às outras stablecoins da Solana.
 * Preços, oferta e histórico: CoinGecko. Contas (≈): Paper Trail.
 */
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Svg, { Line, Path, Rect } from 'react-native-svg'
import { exitValueUsd, pct, usdShort } from '../lib/analysis'
import { cg } from '../lib/data'
import { loc, t } from '../lib/i18n'
import type { TokenReport } from '../lib/types'
import { C, F, S } from '../theme'
import { kindOf, power } from './Anatomy'
import { CALC, FATO, Fine, Mono, SectionHead, Tap } from './ui'

/** Stablecoins da Solana (endereço conferido na CoinGecko) e o id de cada uma. */
const PEERS: { id: string; sym: string; mint: string; peg: 'usd' | 'eur' }[] = [
  { id: 'usd-coin', sym: 'USDC', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', peg: 'usd' },
  { id: 'tether', sym: 'USDT', mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', peg: 'usd' },
  { id: 'paypal-usd', sym: 'PYUSD', mint: '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', peg: 'usd' },
  { id: 'usds', sym: 'USDS', mint: 'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA', peg: 'usd' },
  { id: 'ethena-usde', sym: 'USDe', mint: 'DEkqHyPN7GMRJ5cArtQFAWefqbZb33Hyf6s5iCwjEonT', peg: 'usd' },
  { id: 'global-dollar', sym: 'USDG', mint: '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH', peg: 'usd' },
  { id: 'first-digital-usd', sym: 'FDUSD', mint: '9zNQRsGLjNKwCUU5Gq5LR8beUCPzQMVMqKAi3SSZh54u', peg: 'usd' },
  { id: 'usd1-wlfi', sym: 'USD1', mint: 'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB', peg: 'usd' },
  { id: 'euro-coin', sym: 'EURC', mint: 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr', peg: 'eur' },
]

/** Pontos-base: 1 pb = 0,01%. Um dólar digital saudável fica a poucos pb de 1. */
const bps = (p: number) => Math.round((p - 1) * 10000)
const bpsTxt = (b: number) => `${b > 0 ? '+' : b < 0 ? '−' : ''}${Math.abs(b)} ${t('pb')}`

type Peer = { id: string; sym: string; mint: string; price: number; mcap: number; vol: number; peg: 'usd' | 'eur' }

export function isStable(r: TokenReport) {
  return kindOf(r) === 'stable'
}

export function StablePage({ r, token }: { r: TokenReport; token: string }) {
  const router = useRouter()
  const [hist, setHist] = useState<number[][] | null>(null)
  const [peers, setPeers] = useState<Peer[] | null>(null)
  const [w, setW] = useState(0)
  const co = r.coin
  const eur = PEERS.find((p) => p.mint === token)?.peg === 'eur' || (co?.categories ?? []).some((c) => /eur/i.test(c))

  useEffect(() => {
    if (co?.id) cg<any>(`/coins/${co.id}/market_chart?vs_currency=usd&days=90&interval=daily`).then((x) => setHist(x?.prices ?? [])).catch(() => setHist([]))
    cg<any[]>(`/coins/markets?vs_currency=usd&ids=${PEERS.map((p) => p.id).join(',')}&sparkline=false`)
      .then((x) =>
        setPeers(
          (x ?? [])
            .map((m: any) => {
              const p = PEERS.find((q) => q.id === m.id)!
              return { id: m.id, sym: p.sym, mint: p.mint, peg: p.peg, price: Number(m.current_price) || 0, mcap: Number(m.market_cap) || 0, vol: Number(m.total_volume) || 0 }
            })
            .sort((a: Peer, b: Peer) => b.mcap - a.mcap),
        ),
      )
      .catch(() => setPeers([]))
  }, [co?.id])

  const now = co?.price ?? r.market?.price ?? 0
  // Para stablecoin de euro, a paridade é medida contra o euro: o preço do EURC em dólar dá o câmbio aproximado.
  const eurUsd = peers?.find((p) => p.id === 'euro-coin')?.price ?? null
  const target = eur ? eurUsd ?? null : 1
  const rel = target ? now / target : null
  const b = rel != null ? bps(rel) : null
  const sev = b == null ? C.ink : Math.abs(b) >= 100 ? C.red : Math.abs(b) >= 30 ? C.gold : C.green

  // Histórico de 90 dias (só para as de dólar): pior desvio e dias longe da paridade.
  const ph = !eur && hist ? hist.filter((x) => x[1] > 0) : []
  const worst = ph.length ? ph.reduce((a, x) => (Math.abs(x[1] - 1) > Math.abs(a[1] - 1) ? x : a)) : null
  const off = ph.filter((x) => Math.abs(x[1] - 1) >= 0.005).length

  // Oferta: emitido (demanda chegando) ou queimado (resgates) em 30 e 90 dias.
  const circ = co?.circ ?? null
  const d30 = circ && co?.circAgo?.d30 ? circ - co.circAgo.d30 : null
  const d90 = circ && co?.circAgo?.d90 ? circ - co.circAgo.d90 : null

  // Saída na Solana: custo de vender pela maior pool (modelo simples de pool; pools de stablecoin costumam ser mais fundas).
  const best = [...(r.pools ?? [])].sort((a, b) => b.reserveUsd - a.reserveUsd)[0]
  const liq = (r.pools ?? []).reduce((s, p) => s + p.reserveUsd, 0)
  const cost = (v: number) => (best ? 1 - exitValueUsd(v, best.reserveUsd) / v : null)

  // Concentração: quanto as 10 maiores carteiras seguram.
  const top10 = (r.holders ?? []).slice(0, 10).reduce((s, h) => s + (parseFloat(h.percentage) || 0), 0)
  const mint = power(r.info?.mint_authority)
  const freeze = power(r.info?.freeze_authority)
  const turn = r.market?.vol24 && (co?.mcap ?? r.market?.mcap) ? r.market.vol24 / (co?.mcap ?? r.market!.mcap!) : null

  const H = 64
  const spark = (() => {
    if (!w || ph.length < 5) return null
    const lo = Math.min(0.99, ...ph.map((x) => x[1]))
    const hi = Math.max(1.01, ...ph.map((x) => x[1]))
    const y = (v: number) => H - 4 - ((v - lo) / (hi - lo)) * (H - 8)
    const d = ph.map((x, i) => `${i ? 'L' : 'M'}${((i / (ph.length - 1)) * w).toFixed(1)},${y(x[1]).toFixed(1)}`).join(' ')
    return { d, y }
  })()

  return (
    <View style={{ marginTop: S.m, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 14, shadowColor: '#1B1A16', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 }}>
      <SectionHead first title={t('PÁGINA DA STABLECOIN')} right={eur ? t('PAREADA AO EURO') : t('PAREADA AO DÓLAR')} />

      <Mono size={9.5}>{FATO} {t('PARIDADE AGORA')}</Mono>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s, flexWrap: 'wrap' }}>
        <Text style={{ fontFamily: F.serif, fontSize: 30, color: C.ink }}>{eur ? `€ ${rel ? rel.toLocaleString(loc(), { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : '—'}` : `US$ ${now.toLocaleString(loc(), { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`}</Text>
        {b != null ? <Text style={{ fontFamily: F.monoBold, fontSize: 14, color: sev }}>{bpsTxt(b)}</Text> : null}
      </View>
      <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.body }}>
        {b == null ? t('Sem cotação para medir a paridade.') : Math.abs(b) < 30 ? t('Colada na paridade: o mercado confia no resgate 1 por 1.') : Math.abs(b) < 100 ? t('Um pouco fora da paridade: vale olhar a liquidez e as notícias.') : t('Fora da paridade: o mercado duvida do resgate 1 por 1.')}
      </Text>

      {ph.length >= 5 ? (
        <View style={{ marginTop: S.m }}>
          <Mono size={9.5}>{FATO} {t('PARIDADE NOS ÚLTIMOS {d} DIAS', { d: ph.length - 1 })}</Mono>
          <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H, marginTop: 4 }}>
            {spark ? (
              <Svg width={w} height={H}>
                <Rect x={0} y={spark.y(1.005)} width={w} height={Math.max(1, spark.y(0.995) - spark.y(1.005))} fill={C.green} opacity={0.1} />
                <Line x1={0} x2={w} y1={spark.y(1)} y2={spark.y(1)} stroke={C.green} strokeDasharray="3 4" />
                <Path d={spark.d} stroke={C.ink} strokeWidth={1.6} fill="none" />
              </Svg>
            ) : null}
          </View>
          <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.body }}>
            {t('Pior momento: {p} ({b}) em {d}.', { p: `US$ ${worst![1].toLocaleString(loc(), { maximumFractionDigits: 4 })}`, b: bpsTxt(bps(worst![1])), d: new Date(worst![0]).toLocaleDateString(loc(), { day: '2-digit', month: 'short' }).replace(/\.$/, '') })}{' '}
            {off ? t('{n} dias fecharam a mais de 0,5% do dólar.', { n: off }) : t('Nenhum dia fechou a mais de 0,5% do dólar.')}
          </Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', marginTop: S.m, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
        <Cell label={`${FATO} ${t('EM CIRCULAÇÃO')}`} v={circ ? usdShort(circ * (eur && eurUsd ? eurUsd : 1)).replace(/^US\$\s?/, eur ? '€ ' : 'US$ ') : '—'} />
        <Cell label={`${CALC} ${t('30 DIAS')}`} v={d30 != null ? (d30 >= 0 ? '+' : '−') + usdShort(Math.abs(d30)).replace(/^US\$\s?/, '') : '—'} color={d30 == null ? C.ink : d30 >= 0 ? C.green : C.red} border />
        <Cell label={`${CALC} ${t('90 DIAS')}`} v={d90 != null ? (d90 >= 0 ? '+' : '−') + usdShort(Math.abs(d90)).replace(/^US\$\s?/, '') : '—'} color={d90 == null ? C.ink : d90 >= 0 ? C.green : C.red} border />
      </View>
      <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.body, marginTop: 4 }}>
        {d30 == null ? t('A CoinGecko ainda não tem o histórico de oferta desta stablecoin.') : d30 >= 0 ? t('Emitiu mais do que resgatou em 30 dias: tem gente chegando com dinheiro.') : t('Resgatou mais do que emitiu em 30 dias: tem gente saindo.')}
        {turn != null ? ' ' + t('Gira {p} da oferta por dia.', { p: pct(turn, turn < 0.1 ? 1 : 0) }) : ''}
      </Text>

      <SectionHead title={t('SAIR NA SOLANA')} right={`${CALC} ${t('MAIOR POOL')}`} />
      <View style={{ flexDirection: 'row' }}>
        <Cell label={t('LIQUIDEZ NAS POOLS')} v={liq ? usdShort(liq) : '—'} />
        <Cell label={t('VENDER US$ 100 MIL')} v={costTxt(cost(1e5))} border color={(cost(1e5) ?? 0) >= 0.01 ? C.red : C.ink} />
        <Cell label={t('VENDER US$ 1 MI')} v={costTxt(cost(1e6))} border color={(cost(1e6) ?? 0) >= 0.01 ? C.red : C.ink} />
      </View>

      <SectionHead title={t('QUEM SEGURA E O QUE O EMISSOR PODE')} />
      <Line2 k={t('10 maiores carteiras')} v={top10 ? pct(top10 / 100, 0) + ' ' + t('da oferta') : '—'} />
      <Line2 k={t('Criar novas moedas')} v={mint === 'yes' ? t('sim, o emissor cria no depósito') : mint === 'no' ? t('não') : '—'} />
      <Line2 k={t('Congelar carteiras')} v={freeze === 'yes' ? t('sim: pode bloquear uma carteira') : freeze === 'no' ? t('não') : '—'} hot={freeze === 'yes'} />

      {peers && peers.length ? (
        <>
          <SectionHead title={t('AS STABLECOINS DA SOLANA')} right={`${FATO} COINGECKO`} />
          {peers.map((p) => {
            const rp = p.peg === 'eur' ? (eurUsd ? p.price / eurUsd : null) : p.price
            const pb = rp != null && p.peg === 'usd' ? bps(rp) : null
            const me = p.mint === token
            return (
              <Tap key={p.id} disabled={me} onPress={() => router.push({ pathname: '/token/[addr]', params: { addr: p.mint } })}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: me ? C.paper : 'transparent', paddingHorizontal: me ? 6 : 0, borderRadius: me ? 6 : 0 }}>
                <Text style={{ flex: 1, fontFamily: F.sansSemi, fontSize: 14, color: C.ink }}>{p.sym}{me ? ' ●' : ''}</Text>
                <Text numberOfLines={1} style={{ width: 98, textAlign: 'right', fontFamily: F.mono, fontSize: 12, color: C.body }}>{usdShort(p.mcap)}</Text>
                <Text style={{ width: 70, textAlign: 'right', fontFamily: F.monoBold, fontSize: 12, color: pb == null ? C.mute : Math.abs(pb) >= 100 ? C.red : Math.abs(pb) >= 30 ? C.gold : C.green }}>{pb == null ? '€' : bpsTxt(pb)}</Text>
              </Tap>
            )
          })}
          <Mono size={9} style={{ marginTop: 2 }}>{t('VALOR DE MERCADO · DISTÂNCIA DO DÓLAR')}</Mono>
        </>
      ) : null}

      <Fine>{t('PB = PONTO-BASE (0,01%). OFERTA DE 30 E 90 DIAS: VALOR DE MERCADO ÷ PREÇO DA COINGECKO. CUSTO DE SAÍDA: MODELO SIMPLES DE POOL NA MAIOR POOL; POOLS DE STABLECOIN COSTUMAM SER MAIS FUNDAS, ENTÃO É O PIOR CASO.')}</Fine>
    </View>
  )
}

/** Custo de saída: abaixo de 0,01% vira "<0,01%" em vez de "−0%". */
const costTxt = (c: number | null) => (c == null ? '—' : c < 0.0001 ? '<' + pct(0.0001, 2) : '−' + pct(c, c < 0.01 ? 2 : 1))

function Cell({ label, v, color, border }: { label: string; v: string; color?: string; border?: boolean }) {
  return (
    <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 6, borderLeftWidth: border ? 1 : 0, borderLeftColor: C.line }}>
      <Mono size={9}>{label}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: 17, color: color ?? C.ink, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{v}</Text>
    </View>
  )
}

function Line2({ k, v, hot }: { k: string; v: string; hot?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.s, paddingVertical: 5 }}>
      <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body }}>{k}</Text>
      <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: hot ? C.gold : C.ink, flexShrink: 1, textAlign: 'right' }}>{v}</Text>
    </View>
  )
}
