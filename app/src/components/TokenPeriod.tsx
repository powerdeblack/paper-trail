/**
 * Partes da Pista de um token: períodos (3, 7, 16, 30 dias), maiores carteiras e história.
 * Tudo vem da CoinGecko (velas diárias da maior pool, maiores detentores, ficha da moeda).
 */
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Svg, { Line, Path } from 'react-native-svg'
import { pct, short, usd, usdShort } from '../lib/analysis'
import { loc, t, tp } from '../lib/i18n'
import type { Candle, TokenReport } from '../lib/types'
import { C, F, S, TS } from '../theme'
import { Body, CALC, Chevron, FATO, Mono, SectionHead, Tap } from './ui'
import { useKinds } from '../lib/kinds'
import { Explain, type Term } from './Explain'
import { KindTag, MyLabel, notPerson } from './WalletTags'

export const PERIODS = [3, 7, 16, 30] as const

const day = (sec: number) => new Date(sec * 1000).toLocaleDateString(loc(), { day: '2-digit', month: 'short' }).replace('.', '')
const hour = (sec: number) => new Date(sec * 1000).toLocaleString(loc(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', '')
const date = (iso: string) => new Date(iso).toLocaleDateString(loc(), { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')
const price = (v: number) => usd(v, v < 0.01 ? 6 : v < 1 ? 4 : 2)

/** Idade do token em dias, pela pool mais antiga (ou a curva da pump.fun). */
export function ageDaysOf(r: TokenReport): number | null {
  const ts = [...(r.pools ?? []).map((p) => Date.parse(p.createdAt)), ...(r.curveTrades ?? []).map((x) => Date.parse(x[1]))].filter((x) => Number.isFinite(x))
  return ts.length ? (Date.now() - Math.min(...ts)) / 86400_000 : null
}
/** O menor período que já cobre a vida toda do token: os maiores mostram a mesma coisa. */
export function maxPeriod(age: number | null) {
  if (age == null) return PERIODS[PERIODS.length - 1]
  return PERIODS.find((d) => d >= age) ?? PERIODS[PERIODS.length - 1]
}

export function Periods({ days, onPick, age }: { days: number; onPick: (d: number) => void; age?: number | null }) {
  const top = maxPeriod(age ?? null)
  // Período maior que a vida do token: pula para o que já mostra a vida inteira.
  useEffect(() => {
    if (days > top) onPick(top)
  }, [days, top, onPick])
  return (
    <View style={{ marginTop: S.l }}>
      <View style={{ flexDirection: 'row', gap: S.s }} accessibilityRole="tablist">
        {PERIODS.map((d) => {
          const on = d === days
          const off = d > top
          return (
            <Tap key={d} disabled={off} onPress={() => onPick(d)} accessibilityRole="tab" accessibilityState={{ selected: on, disabled: off }}
              style={{ flex: 1, alignItems: 'center', paddingVertical: S.s, borderRadius: 6, borderWidth: 1.5, borderColor: off ? C.line : C.ink, borderStyle: off ? 'dashed' : 'solid', backgroundColor: on ? C.ink : 'transparent' }}>
              <Text style={{ fontFamily: F.monoBold, fontSize: 13, color: on ? C.paper : off ? C.line : C.ink }}>{t('{d} DIAS', { d })}</Text>
            </Tap>
          )
        })}
      </View>
      {age != null && top < PERIODS[PERIODS.length - 1] ? (
        <Mono size={10} color={C.ink} style={{ marginTop: 4 }}>
          {age < 1 ? t('O TOKEN NASCEU HÁ {h} H: NÃO EXISTE HISTÓRIA MAIS ANTIGA PARA COMPARAR.', { h: Math.max(1, Math.round(age * 24)) }) : t('O TOKEN TEM {n} DIAS: {d} DIAS JÁ MOSTRAM A VIDA INTEIRA DELE.', { n: age.toLocaleString(loc(), { maximumFractionDigits: 1 }), d: top })}
        </Mono>
      ) : null}
    </View>
  )
}

/** Velas do período: diárias, ou de 1 hora (ou 15 min) quando cobrem o período ou a vida toda do token. */
export function lineOf(r: TokenReport, days: number) {
  const daily = (r.candles ?? []).slice(-days)
  const h = r.hourly ?? []
  const from = Date.now() / 1000 - days * 86400
  const covers = h.length > 1 && h[0][0] <= from + 3600
  // Token mais novo que o período: se as velas de 1 h alcançam o primeiro dia dele, mostram a vida toda com mais detalhe.
  const coversLife = daily.length < days && daily.length > 0 && h.length > 1 && h[0][0] <= daily[0][0] + 86400
  const useHourly = h.length > 1 && (daily.length < 3 || covers || coversLife)
  const line: Candle[] = useHourly ? h.filter((x) => x[0] >= from) : daily
  const ch = line.length && line[0][1] ? line[line.length - 1][4] / line[0][1] - 1 : null
  return { daily, useHourly, line, ch }
}

/** Desempenho do período: linha de preço (velas da maior pool) e o giro diário comparado ao valor de mercado. */
export function PeriodCard({ r, days }: { r: TokenReport; days: number }) {
  const [w, setW] = useState(0)
  const { daily, useHourly, line } = lineOf(r, days)
  if (line.length < 2 && !daily.length) return <Body color={C.mute} style={{ marginTop: S.m }}>{t('A CoinGecko ainda não tem o histórico de preço deste token.')}</Body>
  const open = line[0][1]
  const close = line[line.length - 1][4]
  const ch = open ? close / open - 1 : 0
  const hi = Math.max(...line.map((x) => x[2]))
  const lo = Math.min(...line.map((x) => x[3]))
  const up = ch >= 0
  const col = up ? C.green : C.red
  const H = 120
  const pts = line.map((x, i) => [line.length === 1 ? w / 2 : (i / (line.length - 1)) * w, H - 6 - ((x[4] - lo) / Math.max(hi - lo, hi * 1e-9)) * (H - 12)] as const)
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const label = (sec: number) => (useHourly ? hour(sec) : day(sec))
  return (
    <View style={{ marginTop: S.m, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: S.m }}>
      <Mono size={TS.label}>{FATO} {t('DESEMPENHO EM {d} DIAS', { d: days })}</Mono>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: S.s }}>
        <Text style={{ fontFamily: F.serif, fontSize: 30, color: col, letterSpacing: -0.5 }}>
          {up ? '+' : '−'}
          {pct(Math.abs(ch), 1)}
        </Text>
        <Mono size={TS.label}>{price(open)} → {price(close)}</Mono>
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H, marginTop: S.s }} accessibilityLabel={t('Gráfico de preço')}>
        {w > 0 ? (
          <Svg width={w} height={H}>
            <Line x1={0} x2={w} y1={pts[0][1]} y2={pts[0][1]} stroke={C.line} strokeDasharray="4 4" />
            <Path d={`${path} L${w},${H} L0,${H} Z`} fill={col} opacity={0.1} />
            <Path d={path} stroke={col} strokeWidth={2} fill="none" />
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
        <Mono size={9.5}>{label(line[0][0])}</Mono>
        <Mono size={9.5}>{label(line[line.length - 1][0])}</Mono>
      </View>
      <Mono size={TS.label} style={{ marginTop: 2 }}>{t('máx.')} {price(hi)} · {t('mín.')} {price(lo)}</Mono>
      <Mono size={9.5} style={{ marginTop: S.xs }}>
        {(useHourly ? t('PREÇO HORA A HORA NA MAIOR POOL ({p}, {d})', { p: r.mainPool?.name ?? '', d: dexName(r.mainPool?.dex ?? '').toUpperCase() }) : t('PREÇO DIA A DIA NA MAIOR POOL ({p}, {d})', { p: r.mainPool?.name ?? '', d: dexName(r.mainPool?.dex ?? '').toUpperCase() }))}
        {daily.length < days ? ' · ' + tp(Math.max(1, daily.length), 'A POOL TEM {n} DIA', 'A POOL TEM {n} DIAS') : ''}
      </Mono>
      <Turnover r={r} daily={daily} />
    </View>
  )
}

/**
 * Giro: quanto dinheiro passou pelas pools comparado ao tamanho deste token.
 * Leitura isolada: só os números do próprio token (24 h e os dias anteriores dele).
 */
function Turnover({ r, daily }: { r: TokenReport; daily: Candle[] }) {
  const tv = turnoverOf(r)
  if (!tv) return null
  const { m, capNow, ratio24, perTrader, tradesPer, walletShare, vsOwn, rows, v } = tv
  const maxR = Math.max(1.2, ...rows.map((x) => x.ratio))
  const over = rows.filter((x) => x.ratio >= 1).length
  const Hb = 70
  const capName = m.mcap ? t('valor de mercado') : 'FDV'
  return (
    <View style={{ marginTop: S.l, borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.m }}>
      <Mono size={TS.label} color={C.ink} bold>{t('GIRO × TAMANHO DO TOKEN')}</Mono>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, marginTop: S.s }}>
        <Text style={{ fontFamily: F.serif, fontSize: 40, color: v.color, letterSpacing: -1 }}>{ratio24 >= 1 ? times(ratio24) : ratio24 < 0.001 ? '<0,1%'.replace(',', (0.5).toLocaleString(loc()).charAt(1)) : pct(ratio24, ratio24 < 0.01 ? 1 : 0)}</Text>
        <Text style={{ flex: 1, fontFamily: F.sans, fontSize: 14, color: C.ink, lineHeight: 19 }}>
          {ratio24 >= 1
            ? t('Em 24 h passou pelas pools {k} o valor do token inteiro.', { k: times(ratio24) })
            : t('Em 24 h passou pelas pools {p} do valor do token.', { p: ratio24 < 0.005 ? t('menos de 1%') : pct(ratio24, 0) })}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', marginTop: S.s, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
        <Small label={`${FATO} ${t('DINHEIRO QUE GIROU EM 24 H')}`} value={usdShort(m.vol24)} />
        <Small label={`${FATO} ${capName.toUpperCase()}`} value={usdShort(capNow)} border />
      </View>
      {!m.mcap ? <Explain term="fdv" /> : null}

      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.m }}>{t('QUEM FEZ ESSE GIRO')}</Mono>
      <Fact k={`${FATO} ${t('Carteiras diferentes')}`} v={m.traders24.toLocaleString(loc())} />
      <Fact k={`${FATO} ${t('Negócios')}`} v={`${m.trades24.toLocaleString(loc())} · ${t('{k} por carteira', { k: tradesPer.toLocaleString(loc(), { maximumFractionDigits: 1 }) })}`} hot={tradesPer >= 20} />
      <Fact k={`${CALC} ${t('Média por carteira')}`} v={`${usdShort(perTrader)} · ${t('{p} do token', { p: walletShare < 0.001 ? '<0,1%'.replace(',', (0.5).toLocaleString(loc()).charAt(1)) : pct(walletShare, walletShare < 0.1 ? 1 : 0) })}`} hot={walletShare >= 0.01} />

      {rows.length > 1 ? (
        <>
          <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.m }}>{t('GIRO DE CADA DIA')}</Mono>
          <View style={{ height: Hb, marginTop: S.s, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }} accessibilityLabel={t('Giro por dia comparado ao valor de mercado')}>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: Hb / maxR, borderTopWidth: 1, borderColor: C.red, borderStyle: 'dashed' }} />
            {rows.map((x) => (
              <View key={x.ts} style={{ flex: 1, height: Math.max(2, (Math.min(x.ratio, maxR) / maxR) * Hb), backgroundColor: x.ratio >= 1 ? C.red : C.ink, opacity: x.ratio >= 1 ? 0.85 : 0.55, borderRadius: 1 }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Mono size={9.5}>{day(rows[0].ts)}</Mono>
            <Mono size={9.5} color={C.red}>- - {t('linha = 1× o valor do token')}</Mono>
            <Mono size={9.5}>{day(rows[rows.length - 1].ts)}</Mono>
          </View>
          <Body size={12.5} style={{ marginTop: S.xs }}>
            {over
              ? tp(over, 'Em {n} de {d} dias o giro passou do valor do token.', 'Em {n} de {d} dias o giro passou do valor do token.', { d: rows.length })
              : t('Em nenhum dia o giro passou do valor do token.')}
            {vsOwn != null && vsOwn >= 2 ? ' ' + (vsOwn > 50 ? t('Hoje o giro está muito acima dos dias anteriores, que quase não tiveram negócios.') : t('Hoje o giro é {k} a média dos dias anteriores.', { k: times(vsOwn) })) : ''}
          </Body>
        </>
      ) : null}

      <View style={{ marginTop: S.m, backgroundColor: v.color + '14', borderLeftWidth: 4, borderLeftColor: v.color, padding: S.s, borderRadius: 4 }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: v.color }}>{CALC} {v.title}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: 2, lineHeight: 18 }}>{v.text}</Text>
        {v.color === C.red ? <Explain term="wash" /> : null}
      </View>
      <Mono size={9.5} style={{ marginTop: S.xs }}>
        {t('GIRO, VALOR E CARTEIRAS: COINGECKO · CONTAS E LEITURA: PAPER TRAIL · É UM SINAL, NÃO UMA PROVA')}
      </Mono>
    </View>
  )
}

/**
 * Para quem põe liquidez: quanto cada dólar da maior pool girou em 24 h (giro ÷ liquidez, dados da CoinGecko).
 * O rendimento em taxas é esse giro × a taxa da pool; a CoinGecko não informa a taxa, então não supomos nenhuma.
 * Ao lado, a perda impermanente, que é só matemática de pool 50/50: se o token cai 50%, a parte vale √0,5 ≈ 71%.
 */
const DEX: Record<string, string> = { raydium: 'Raydium', 'raydium-clmm': 'Raydium CLMM', 'raydium-cp': 'Raydium CPMM', orca: 'Orca', meteora: 'Meteora', 'meteora-damm-v2': 'Meteora DAMM', 'pumpswap': 'PumpSwap', 'pump-fun': 'pump.fun', 'daos-fun': 'daos.fun', phoenix: 'Phoenix', 'raydium-launchlab': 'Raydium LaunchLab' }
export const dexName = (id: string) => DEX[id] ?? id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
export function poolYieldOf(r: TokenReport) {
  const p = [...(r.pools ?? [])].filter((x) => x.dex !== 'pump-fun' && x.reserveUsd >= 1000).sort((a, b) => b.reserveUsd - a.reserveUsd)[0]
  if (!p || !p.volume24h) return null
  const turn = p.volume24h / p.reserveUsd
  if (turn < 0.01) return null
  return { pool: p, turn }
}

export function PoolYield({ r }: { r: TokenReport }) {
  const y = poolYieldOf(r)
  if (!y) return null
  return (
    <View style={{ marginTop: S.m, borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.m }}>
      <Mono size={TS.label} color={C.ink} bold>{t('PARA QUEM PÕE LIQUIDEZ NA POOL')}</Mono>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s, marginTop: 2 }}>
        <Text style={{ fontFamily: F.serif, fontSize: 30, color: C.ink }}>{times(y.turn)}</Text>
        <Mono size={TS.label} bold>{t('GIRO DA POOL EM 24 H')}</Mono>
      </View>
      <Body size={13} style={{ marginTop: 2 }}>
        {CALC} {t('Na maior pool ({d}) há {l} de liquidez e giraram {v} em 24 h: cada US$ 1 da pool girou {k}. Quem põe liquidez ganha a taxa da pool sobre esse giro: rendimento do dia = taxa da pool × {n}.', { d: dexName(y.pool.dex), l: usdShort(y.pool.reserveUsd), v: usdShort(y.pool.volume24h), k: times(y.turn), n: y.turn.toLocaleString(loc(), { maximumFractionDigits: 2 }) })}
      </Body>
      <Body size={13} color={C.red} style={{ marginTop: 4 }}>
        {t('O outro lado: se o token cair 50%, a sua parte na pool vale ≈ 71% do que você pôs (perda impermanente). As taxas precisam cobrir isso.')}
      </Body>
      <Body size={12} color={C.mute} style={{ marginTop: 4 }}>{t('A CoinGecko não informa a taxa de cada pool: confira na DEX antes. Giro alto atrai liquidez, mas giro falso some de um dia para o outro.')}</Body>
    </View>
  )
}

/** Giro de 24 h ÷ valor do token e a leitura (compartilhado com o quadro do caso). Só números deste token. */
export function turnoverOf(r: TokenReport) {
  const m = r.market
  if (!m || !m.price) return null
  // Tokens em circulação: valor de mercado ÷ preço; sem ele, a oferta total (a CoinGecko chama de FDV).
  const circ = m.mcap && m.price ? m.mcap / m.price : m.supply
  const capNow = m.mcap ?? m.fdv ?? circ * m.price
  if (!capNow) return null
  const ratio24 = m.vol24 / capNow
  const perTrader = m.traders24 ? m.vol24 / m.traders24 : 0
  const tradesPer = m.traders24 ? m.trades24 / m.traders24 : 0
  // Quanto do token inteiro cada carteira girou, em média.
  const walletShare = perTrader / capNow
  const rows = (r.candles ?? []).slice(-31).map((x) => ({ ts: x[0], ratio: x[5] / Math.max(1, x[4] * circ) }))
  const prev = rows.slice(0, -1).map((x) => x.ratio).filter((x) => x > 0)
  const avgPrev = prev.length >= 2 ? prev.reduce((a, b) => a + b, 0) / prev.length : 0
  const vsOwn = avgPrev ? ratio24 / avgPrev : null
  return { m, circ, capNow, ratio24, perTrader, tradesPer, walletShare, vsOwn, rows, v: verdict(ratio24, m.traders24, tradesPer, walletShare) }
}

/**
 * Leitura do giro, com limites fixos sobre os números deste token.
 * Giro de 1× = o valor do token inteiro trocou de mãos em 24 h. "Repetido" pede giro alto E poucos girando muito.
 */
function verdict(ratio: number, traders: number, tradesPer: number, walletShare: number): { color: string; title: string; text: string } {
  const few = traders < 300 || tradesPer >= 20 || walletShare >= 0.01
  const why =
    walletShare >= 0.01
      ? t('cada carteira girou em média {p} do token inteiro', { p: pct(walletShare, walletShare < 0.1 ? 1 : 0) })
      : tradesPer >= 20
        ? t('cada carteira fez em média {k} negócios', { k: Math.round(tradesPer) })
        : t('só {n} carteiras fizeram todo esse volume', { n: traders })
  if (ratio >= 10)
    return { color: C.red, title: t('Volume desproporcional'), text: t('Girou {k} o valor do token em um dia: o mesmo dinheiro passou de mão em mão muitas vezes. {w}. É o padrão de wash trading: volume inflado para o token parecer movimentado.', { k: times(ratio), w: cap(why) }) }
  if (ratio >= 1 && few)
    return { color: C.red, title: t('Parece giro repetido'), text: t('O valor do token inteiro trocou de mãos em 24 h e {w}. Poucos girando muito é o padrão de wash trading.', { w: why }) }
  if (ratio >= 1)
    return { color: '#B5651D', title: t('Giro alto com muita gente'), text: t('O valor do token inteiro trocou de mãos em 24 h, mas espalhado por muitas carteiras com pouco dinheiro cada. Parece euforia de verdade, não repetição.') }
  if (ratio >= 0.5)
    return { color: C.gold, title: t('Giro alto'), text: t('Mais da metade do valor do token trocou de mãos em 24 h. Muito para uma ação, comum em memecoins.') }
  return { color: C.green, title: t('Giro normal para o tamanho'), text: t('Menos da metade do valor do token trocou de mãos em 24 h. Nada fora do comum aqui.') }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const times = (x: number) => (x >= 10 ? Math.round(x) : x.toLocaleString(loc(), { maximumFractionDigits: 1 })) + '×'

function Small({ label, value, border }: { label: string; value: string; border?: boolean }) {
  return (
    <View style={{ flex: 1, paddingVertical: S.s, paddingHorizontal: border ? S.s : 0, borderLeftWidth: border ? 1 : 0, borderLeftColor: C.line }}>
      <Mono size={9.5}>{label}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: 19, color: C.ink }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  )
}

function Fact({ k, v, hot }: { k: string; v: string; hot?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: S.s, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
      <Mono size={TS.label}>{k}</Mono>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: F.monoBold, fontSize: 13, color: hot ? C.red : C.ink }}>{v}</Text>
    </View>
  )
}

/** As 10 maiores carteiras: quanto têm e quanto vale. Tocar abre a carteira para seguir. */
export function Holders({ r, dev, onPick }: { r: TokenReport; dev?: string | null; onPick: (wallet: string) => void }) {
  const h = (r.holders ?? []).slice(0, 10)
  const kinds = useKinds(h.map((x) => x.address), Object.fromEntries(h.map((x) => [x.address, x.label])))
  if (!h.length) return null
  const top10 = h.reduce((s, x) => s + parseFloat(x.percentage || '0'), 0)
  // Tirando pools, cofres, staking e corretoras: quanto as maiores "pessoas" têm.
  const known = h.filter((x) => kinds[x.address]).length
  const parked = h.filter((x) => notPerson(kinds[x.address])).reduce((s, x) => s + parseFloat(x.percentage || '0'), 0)
  return (
    <>
      <SectionHead title={t('MAIORES CARTEIRAS')} right={`${FATO} ${t('top 10: {p}%', { p: top10.toLocaleString(loc(), { maximumFractionDigits: 1 }) })}`} />
      {h.map((x) => {
        const p = parseFloat(x.percentage || '0')
        const k = kinds[x.address]
        const tag = x.address === dev ? t('CRIADOR') : x.label && x.label !== 'LP' && !k ? x.label.toUpperCase() : null
        return (
          <Tap key={x.address} onPress={() => onPick(x.address)} accessibilityRole="button" accessibilityLabel={t('Investigar a carteira {a}', { a: short(x.address) })}
            style={{ paddingVertical: S.s, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
              <Mono size={12} color={C.ink} style={{ width: 22 }}>{x.rank}</Mono>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.ink }}>
                  {short(x.address)}
                  {tag ? <Text style={{ fontFamily: F.monoBold, fontSize: 10, color: x.address === dev ? C.red : C.mute }}>  {tag}</Text> : null}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                  <KindTag k={k} />
                  <MyLabel address={x.address} />
                </View>
                <View style={{ height: 5, backgroundColor: C.line, borderRadius: 3, marginTop: 4 }}>
                  <View style={{ width: `${Math.min(100, p)}%`, height: 5, backgroundColor: x.address === dev ? C.red : C.ink, borderRadius: 3 }} />
                </View>
              </View>
              <View style={{ alignItems: 'flex-end', minWidth: 76 }}>
                <Mono size={12} bold color={C.ink}>{p.toLocaleString(loc(), { maximumFractionDigits: 2 })}%</Mono>
                {x.value ? <Mono size={TS.label}>{usdShort(parseFloat(x.value))}</Mono> : null}
              </View>
              <Chevron />
            </View>
          </Tap>
        )
      })}
      {known && parked > 0 ? (
        <Body size={12.5} style={{ marginTop: S.s }}>
          {CALC} {t('{p}% do top 10 está em pools, cofres, staking ou corretoras. Tirando esses, as maiores carteiras comuns têm {q}%.', { p: parked.toLocaleString(loc(), { maximumFractionDigits: 1 }), q: Math.max(0, top10 - parked).toLocaleString(loc(), { maximumFractionDigits: 1 }) })}
        </Body>
      ) : null}
      <Body size={12} color={C.mute} style={{ marginTop: S.xs }}>
        {t('Toque numa carteira para ver o que ela fez. O tipo de cada conta (pool, staking, bloqueio…) vem da própria rede Solana.')}
      </Body>
    </>
  )
}

/** História do token em fatos curtos, cada um com a origem. */
export function Story({ r }: { r: TokenReport }) {
  const facts: { k: string; v: string; term?: Term }[] = []
  const born = (r.pools ?? []).map((p) => p.createdAt).filter(Boolean).sort()[0]
  if (born) facts.push({ k: t('NASCEU'), v: t('primeira pool em {d}', { d: date(born) }) })
  const lpRaw = r.info?.launchpad_details
  // A CoinGecko às vezes manda os dados da curva vazios (sem porcentagem e sem graduação): aí não há curva para mostrar.
  const lp = lpRaw && (lpRaw.completed || typeof lpRaw.graduation_percentage === 'number') ? lpRaw : null
  if (lp?.completed && lp.completed_at) facts.push({ term: 'graduar', k: t('GRADUOU'), v: t('saiu da curva da pump.fun em {d}', { d: date(lp.completed_at) }) })
  else if (lp && !lp.completed) facts.push({ term: 'curva', k: t('NA CURVA'), v: t('{p}% do caminho para graduar na pump.fun', { p: Math.round(lp.graduation_percentage ?? 0) }) })
  const co = r.coin
  if (co?.ath && co.athDate) {
    facts.push({ k: t('PICO'), v: t('{p} em {d}', { p: price(co.ath), d: date(co.athDate) }) + (co.athChange != null ? ' · ' + t('hoje {c}% abaixo', { c: Math.abs(co.athChange).toLocaleString(loc(), { maximumFractionDigits: 0 }) }) : '') })
  }
  if (co?.atl && co.atlDate) facts.push({ k: t('FUNDO'), v: t('{p} em {d}', { p: price(co.atl), d: date(co.atlDate) }) })
  if (co?.rank) facts.push({ k: t('RANKING'), v: t('#{n} em valor de mercado na CoinGecko', { n: co.rank }) + (co.mcap ? ` · ${usdShort(co.mcap)}` : '') })
  const hc = r.info?.holders
  if (hc?.count) facts.push({ k: t('DETENTORES'), v: t('{n} carteiras', { n: hc.count.toLocaleString(loc()) }) + (hc.distribution_percentage?.top_10 ? ' · ' + t('as 10 maiores têm {p}%', { p: parseFloat(hc.distribution_percentage.top_10).toLocaleString(loc(), { maximumFractionDigits: 1 }) }) : '') })
  const dh = r.info?.developer_holding_percentage
  if (dh != null && dh !== '') facts.push({ k: t('CRIADOR'), v: t('ainda tem {p}% do total', { p: parseFloat(dh).toLocaleString(loc(), { maximumFractionDigits: 2 }) }) })
  const liq = (r.pools ?? []).reduce((s, p) => s + p.reserveUsd, 0)
  if (liq) facts.push({ k: t('LIQUIDEZ'), v: t('{v} em {n} pools', { v: usdShort(liq), n: r.pools.length }) })
  if (co?.categories?.length) facts.push({ k: t('CATEGORIA'), v: co.categories.join(' · ') })
  if (!facts.length) return null
  return (
    <>
      <SectionHead title={t('HISTÓRIA DO TOKEN')} right={`${FATO} COINGECKO`} />
      {facts.map((f) => (
        <View key={f.k} style={{ flexDirection: 'row', gap: S.m, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
          <Mono size={TS.label} color={C.ink} style={{ width: 92 }}>{f.k}</Mono>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.sans, fontSize: 14, color: C.ink }}>{f.v}</Text>
            {f.term ? <Explain term={f.term} /> : null}
          </View>
        </View>
      ))}
    </>
  )
}
