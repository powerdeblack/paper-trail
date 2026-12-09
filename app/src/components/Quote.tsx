/**
 * Cotação: o preço agora, um gráfico que se toca para ler cada ponto (24 H · 7 D · 30 D) com o volume embaixo,
 * a faixa de 24 h e os números do token ao lado (valor de mercado, FDV, volume, apostas abertas, oferta).
 * Tudo vem da CoinGecko: as velas são da maior pool do token na Solana.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Platform, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import Svg, { G as SvgG, Line, Path, Rect, Circle, Polygon } from 'react-native-svg'
import { amountShort, pct, price, short, tick, usdShort } from '../lib/analysis'
import { cg, holderSells, type HolderSell } from '../lib/data'
import { bollinger, ema, fibonacci, ichimoku, levels, macd, pivots, regression, rsi, vwap } from '../lib/scalp'
import { loadKinds } from '../lib/kinds'
import { kindOf } from './Anatomy'
import { loc, t } from '../lib/i18n'
import type { Candle, TokenReport } from '../lib/types'
import { C, F, S, TS } from '../theme'
import { Leverage, leverageMath, leverageOf, RiskReward } from './Anatomy'
import { dexName, PoolYield, times } from './TokenPeriod'
import { FATO, Mono, Tap, Fine } from './ui'

type Range = '1m' | '5m' | '15m' | '1h' | '4h' | '1d'
/** Tempo de cada vela: unidade e agrupamento da CoinGecko e quantas velas buscar. */
const TF: Record<Range, [string, number, number]> = { '1m': ['minute', 1, 300], '5m': ['minute', 5, 300], '15m': ['minute', 15, 300], '1h': ['hour', 1, 300], '4h': ['hour', 4, 300], '1d': ['day', 1, 365] }
const TFS = Object.keys(TF) as Range[]
const TF_LABEL: Record<Range, string> = { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1H', '4h': '4H', '1d': '1D' }
/** Velas já buscadas nesta sessão (pool + tempo). */
const SERIES: Record<string, Candle[]> = {}
type Overlay = 'velas' | 'ema' | 'vwap' | 'niveis' | 'ichimoku' | 'bollinger' | 'fib' | 'reg' | 'pivos'
const EMA9 = '#B7791F'
const EMA21 = '#6A4BC4'
const VWAP = '#2B6CB0'
const TENKAN = '#2563EB'
const KIJUN = '#9B2C2C'
const BOLL = '#718096'
const FIB = '#B7791F'

/** Velas do tempo escolhido: as buscadas da maior pool; sem elas, as que já vieram no relatório (hora e dia). */
function seriesOf(r: TokenReport, range: Range, got?: Partial<Record<Range, Candle[]>>): Candle[] {
  const x = got?.[range]
  if (x && x.length >= 3) return x
  if (range === '1h') return r.hourly ?? []
  if (range === '1d') return r.candles ?? []
  return []
}

/** Preço no eixo: sem o símbolo da moeda, para caber na coluna. */
const axis = (v: number) => price(v).replace(/^US\$\s?|^\$/, '')

const NOT_PEOPLE = new Set(['pool', 'curve', 'lock', 'stake', 'vault', 'multisig', 'program', 'exchange'])

/** As 10 maiores carteiras de pessoas (sem pools, cofres, corretoras e programas) e as vendas delas do token. */
function useTopSells(r: TokenReport, token: string) {
  const h = (r.holders ?? []).slice(0, 10)
  const key = h.map((x) => x.address).join(',')
  const [state, setState] = useState<{ sells: HolderSell[] | null; people: number; ready: boolean }>({ sells: null, people: 0, ready: false })
  useEffect(() => {
    let live = true
    setState({ sells: null, people: 0, ready: false })
    if (!h.length) return
    // Sem resposta da rede sobre o tipo de conta, a carteira entra: pool e cofre não fazem negócios próprios, então não aparecem.
    loadKinds(h.map((x) => x.address), Object.fromEntries(h.map((x) => [x.address, x.label])))
      .catch(() => ({}) as Record<string, { kind: string }>)
      .then((kinds) => {
        const people = h.filter((x) => !NOT_PEOPLE.has(kinds[x.address]?.kind ?? '')).map((x) => ({ address: x.address, rank: x.rank }))
        if (!live) return
        setState({ sells: people.length ? null : [], people: people.length, ready: true })
        if (people.length) holderSells(token, people).then((sells) => live && setState({ sells, people: people.length, ready: true }))
      })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, token])
  return state
}

export function Quote({ r, token }: { r: TokenReport; token: string }) {
  const { width: screen } = useWindowDimensions()
  const top = useTopSells(r, token)
  const pool = r.mainPool?.address
  const ranges = useMemo(() => (pool ? TFS : (['1h', '1d'] as Range[]).filter((k) => seriesOf(r, k).length >= 3)), [r, pool])
  const [range, setRange] = useState<Range | null>(null)
  const cur = range && ranges.includes(range) ? range : ranges.includes('1h') ? '1h' : ranges[0]
  // Velas do tempo escolhido, buscadas quando ele é escolhido; as de minuto se renovam a cada 30 s, as outras a cada 5 min.
  const [got, setGot] = useState<Partial<Record<Range, Candle[]>>>(() => (pool ? Object.fromEntries(TFS.filter((k) => SERIES[pool + token + k]).map((k) => [k, SERIES[pool + token + k]])) : {}))
  const [loading, setLoading] = useState(false)
  const [ov, setOv] = useState<Overlay[]>([])
  useEffect(() => {
    if (!pool || !cur) return
    let alive = true
    const [unit, agg, lim] = TF[cur]
    const get = () => {
      if (!SERIES[pool + token + cur]) setLoading(true)
      cg<any>(`/onchain/networks/solana/pools/${pool}/ohlcv/${unit}?aggregate=${agg}&limit=${lim}&currency=usd&token=${token}`)
        .then((x) => {
          const c: Candle[] = (x?.data?.attributes?.ohlcv_list ?? []).map((v: number[]) => [v[0], v[1], v[2], v[3], v[4], v[5]] as Candle).sort((a: Candle, b: Candle) => a[0] - b[0])
          if (c.length) SERIES[pool + token + cur] = c
          if (alive && c.length) setGot((m) => ({ ...m, [cur]: c }))
        })
        .catch(() => {})
        .finally(() => alive && setLoading(false))
    }
    get()
    const id = setInterval(get, unit === 'minute' ? 30000 : 300000)
    return () => { alive = false; clearInterval(id) }
  }, [pool, cur])
  const has = (o: Overlay) => ov.includes(o)
  // Lápis: rabiscos sobre o gráfico (cada traço é uma lista de pontos) e o print guardado na galeria.
  const [pen, setPen] = useState(false)
  const [ink, setInk] = useState<number[][]>([])
  const [saved, setSaved] = useState<string | null>(null)
  const shot = useRef<any>(null)
  // Janela do gráfico: quantas velas aparecem (pinça com dois dedos, ou + e −) e quantas velas volta no tempo (arrastar).
  const [span, setSpan] = useState(80)
  // Preço ou valor de mercado: as mesmas velas multiplicadas pela oferta em circulação.
  const [mode, setMode] = useState<'price' | 'mcap'>('price')
  const [pan, setPan] = useState(0)
  // Tela cheia deitada, só o gráfico.
  const [full, setFull] = useState(false)
  const [wFull, setWFull] = useState(0)
  const [hFull, setHFull] = useState(0)
  const turn = (land: boolean) => {
    try {
      const SO = require('expo-screen-orientation')
      if (land) SO.lockAsync(SO.OrientationLock.LANDSCAPE).catch(() => {})
      else SO.unlockAsync().catch(() => {})
    } catch {}
  }
  const openFull = () => { setFull(true); setPick(null); turn(true) }
  const closeFull = () => { setFull(false); turn(false) }
  const [wIn, setW] = useState(0)
  const [pick, setPick] = useState<number | null>(null)
  const [tool, setTool] = useState<'long' | 'short' | 'pools' | null>(null)
  const [L, setL] = useState(5)
  const m = r.market
  const co = r.coin
  // Gestos: guardado antes do retorno abaixo, para a ordem dos hooks nunca mudar.
  const g = useRef({ mode: '', x0: 0, d0: 0, span0: 0, pan0: 0, t0: 0, moved: false, lx: 0 }).current
  if (!m?.price) return null
  const supply = co?.circ || m.supply || 0
  const k = mode === 'mcap' && supply > 0 ? supply : 1
  const raw = cur ? seriesOf(r, cur, got) : []
  const all: Candle[] = k === 1 ? raw : raw.map((x) => [x[0], x[1] * k, x[2] * k, x[3] * k, x[4] * k, x[5]] as Candle)
  const fmtV = (v: number) => (k !== 1 ? usdShort(v) : stable ? 'US$ ' + v.toLocaleString(loc(), { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : price(v))
  const axisV = (v: number) => (k === 1 ? axis(v) : usdShort(v).replace(/^US\$\s?|^\$/, ''))
  const vis = Math.max(Math.min(10, all.length), Math.min(span, all.length))
  const panC = Math.max(0, Math.min(pan, all.length - vis))
  const end = all.length - panC
  const start = Math.max(0, end - vis)
  const line = all.slice(start, end)
  const cut = <T,>(a: T[]) => a.slice(start, end)
  // Stablecoin: o preço e a faixa de 24 h vêm da CoinGecko (média do mercado); uma pool sozinha oscila mais e confunde.
  const stable = kindOf(r) === 'stable' && !!r.coin?.price
  const now = stable ? r.coin!.price! : m.price

  // Faixa de 24 h: mínima e máxima das velas do último dia.
  const day = (r.hourly ?? []).filter((x) => x[0] >= Date.now() / 1000 - 86400)
  const lo24 = stable && r.coin?.low24 ? Math.min(r.coin.low24, now) : day.length ? Math.min(...day.map((x) => x[3]), now) : null
  const hi24 = stable && r.coin?.high24 ? Math.max(r.coin.high24, now) : day.length ? Math.max(...day.map((x) => x[2]), now) : null
  const ch24 = day.length && day[0][1] ? now / day[0][1] - 1 : null

  const H = full ? Math.max(120, hFull - 190) : 230
  const VH = full ? 26 : 34
  const w = full ? wFull : wIn
  const hi = line.length ? Math.max(...line.map((x) => x[2])) : 0
  const lo = line.length ? Math.min(...line.map((x) => x[3])) : 0
  const ySpan = Math.max(hi - lo, hi * 1e-9)
  const yOf = (v: number) => H - 8 - ((v - lo) / ySpan) * (H - 16)
  const G = 58 // coluna dos preços à direita, fora da linha (como na CoinGecko)
  const pw = Math.max(0, w - G)
  const pts = line.map((x, i) => [(i / Math.max(1, line.length - 1)) * pw, yOf(x[4])] as const)
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const vmax = Math.max(1, ...line.map((x) => x[5]))
  // Camadas de scalper sobre as mesmas velas.
  const clampY = (v: number) => Math.max(0, Math.min(H, yOf(v)))
  const pathOf = (vals: (number | null)[]) => vals.map((v, i) => (v == null ? '' : `${vals[i - 1] == null ? 'M' : 'L'}${pts[i][0].toFixed(1)},${clampY(v).toFixed(1)}`)).join(' ')
  // As contas rodam sobre a série inteira e depois cortam a janela do zoom (a média do começo da janela conta o que veio antes).
  const e9 = has('ema') && all.length > 9 ? cut(ema(all, 9)) : null
  const e21 = has('ema') && all.length > 21 ? cut(ema(all, 21)) : null
  const vw = has('vwap') && all.length > 2 ? cut(vwap(all)) : null
  const lv = has('niveis') && line.length > 7 ? levels(line, line[line.length - 1][4]) : null
  const rs = all.length > 15 ? rsi(all.slice(0, end)) : null
  const ich = has('ichimoku') && all.length > 26 ? (() => { const x = ichimoku(all); return { tenkan: cut(x.tenkan), kijun: cut(x.kijun), spanA: cut(x.spanA), spanB: cut(x.spanB) } })() : null
  const bb = has('bollinger') && all.length > 20 ? (() => { const x = bollinger(all); return { mid: cut(x.mid), up: cut(x.up), dn: cut(x.dn) } })() : null
  const fib = has('fib') ? fibonacci(line) : null
  const md = macd(all.slice(0, end))
  const rg = has('reg') ? regression(line) : null
  const pv = has('pivos') ? pivots(line) : null
  // Vendas das maiores carteiras dentro do período do gráfico: posição pelo horário, no ponto do preço mais próximo.
  const t0 = line[0]?.[0] ?? 0
  const t1 = line[line.length - 1]?.[0] ?? 0
  const step = line.length > 1 ? (t1 - t0) / (line.length - 1) : 0
  const idxOf = (ts: number) => Math.max(0, Math.min(line.length - 1, Math.round((ts - t0) / Math.max(1, step))))
  const marks = (top.sells ?? []).filter((x) => x.ts >= t0 - step && x.ts <= t1 + step && line.length > 1)
  const smax = Math.max(1, ...marks.map((x) => x.usd))
  const soldTotal = marks.reduce((a, x) => a + x.usd, 0)
  const sellers = new Set(marks.map((x) => x.wallet)).size
  const atPick = pick != null ? marks.filter((x) => idxOf(x.ts) === pick) : []
  // Simulador: onde uma aposta alavancada aberta agora seria zerada (sem taxas nem margem de manutenção).
  const side = tool === 'long' || tool === 'short' ? tool : null
  const liqP = side ? (side === 'long' ? now * (1 - 1 / L) : now * (1 + 1 / L)) : null
  const liqS = liqP != null ? liqP * k : null
  const liqIn = liqS != null && liqS >= lo && liqS <= hi
  const lm = side ? leverageMath(r) : null
  const lrow = lm?.rows.find((x) => x.L === L)
  const hits = lrow ? (side === 'long' ? lrow.longs : lrow.shorts) : null
  const first = line[0]?.[1] ?? 0
  const sel = pick != null && line[pick] ? line[pick] : null
  const shown = sel ? sel[4] : now * k
  // Stablecoin: a variação das velas de uma pool é ruído; a distância do dólar fica na página da stablecoin.
  const chg = first && !stable ? (sel ? sel[4] : line[line.length - 1]?.[4] ?? now) / first - 1 : null
  const col = (chg ?? 0) >= 0 ? C.green : C.red
  const wide0 = line.length > 1 && line[line.length - 1][0] - line[0][0] > 86400
  const when = (sec: number) =>
    new Date(sec * 1000).toLocaleString(loc(), cur === '1d' ? { day: '2-digit', month: 'short', ...(line.length > 200 ? { year: '2-digit' } : {}) } : wide0 ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' }).replace('.', '')
  const idxAt = (x: number) => Math.max(0, Math.min(line.length - 1, Math.round((Math.min(x, pw) / Math.max(1, pw)) * (line.length - 1))))
  const labelOf = TF_LABEL
  // Gestos: um dedo arrasta no tempo, dois dedos fazem pinça (aproximar e afastar), um toque parado lê a vela.
  const dist = (ts: any[]) => Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY)
  const zoomTo = (n: number) => { setSpan(Math.max(10, Math.min(all.length || 10, Math.round(n)))); setPick(null); setInk([]) }
  const gStart = (e: any) => {
    const ts = e.nativeEvent.touches ?? []
    if (pen) { setInk([...ink, [e.nativeEvent.locationX, e.nativeEvent.locationY]]); return true }
    Object.assign(g, { mode: ts.length >= 2 ? 'pinch' : 'pan', x0: e.nativeEvent.pageX, d0: ts.length >= 2 ? dist(ts) : 0, span0: vis, pan0: panC, t0: Date.now(), moved: false, lx: e.nativeEvent.locationX })
    return true
  }
  const gMove = (e: any) => {
    if (pen) { setInk((k) => [...k.slice(0, -1), [...(k[k.length - 1] ?? []), e.nativeEvent.locationX, e.nativeEvent.locationY]]); return }
    const ts = e.nativeEvent.touches ?? []
    if (ts.length >= 2) {
      if (g.mode !== 'pinch') Object.assign(g, { mode: 'pinch', d0: dist(ts), span0: vis, pan0: panC })
      const d = dist(ts)
      if (g.d0 > 0 && d > 0) { g.moved = true; setPick(null); setSpan(Math.max(10, Math.min(all.length, Math.round(g.span0 * (g.d0 / d))))) }
      return
    }
    if (g.mode !== 'pan') return
    const dx = e.nativeEvent.pageX - g.x0
    if (!g.moved && Math.abs(dx) < 6) return
    g.moved = true
    setPick(null)
    const per = pw / Math.max(1, vis)
    setPan(Math.max(0, Math.min(all.length - vis, g.pan0 + Math.round(dx / Math.max(1, per)))))
  }
  const gEnd = () => {
    if (!pen && g.mode === 'pan' && !g.moved && Date.now() - g.t0 < 600 && line.length > 1) {
      const i = idxAt(g.lx)
      setPick(pick === i ? null : i)
    }
    g.mode = ''
  }

  const mcap = m.mcap ?? co?.mcap ?? null
  const stats: { k: string; v: string; hot?: boolean }[] = [
    ...(mcap ? [{ k: t('Valor de mercado'), v: usdShort(mcap) }] : []),
    { k: t('Volume 24 h nas pools da Solana'), v: usdShort(m.vol24) },
    ...((r.pools ?? []).length ? [{ k: t('Liquidez nas pools'), v: usdShort((r.pools ?? []).reduce((s, p) => s + p.reserveUsd, 0)) }] : []),
    ...(co?.ath && !stable ? [{ k: t('Recorde de preço'), v: price(co.ath) + (co.athChange != null ? ` · ${co.athChange >= 0 ? '+' : '−'}${pct(Math.abs(co.athChange) / 100, 0)}` : ''), hot: (co.athChange ?? 0) <= -80 }] : []),
  ]
  const wide = screen >= 720

  const chart = (
    <View style={{ flex: wide ? 1.4 : undefined }}>
      {ranges.length ? (
        <View style={{ flexDirection: 'row', gap: 4, marginTop: S.s, alignItems: 'center' }}>
          {ranges.map((k) => (
            <Tap key={k} onPress={() => { setRange(k); setPan(0); setPick(null); setInk([]) }} accessibilityRole="button" accessibilityState={{ selected: k === cur }}
              style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: k === cur ? C.ink : C.line, backgroundColor: k === cur ? C.ink : 'transparent' }}>
              <Mono size={10.5} bold color={k === cur ? C.paper : C.ink}>{labelOf[k]}</Mono>
            </Tap>
          ))}
          <View style={{ flex: 1 }} />
          <Tap onPress={full ? closeFull : openFull} accessibilityRole="button" accessibilityLabel={full ? t('Fechar tela cheia') : t('Tela cheia deitada')} hitSlop={6}
            style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: full ? C.ink : C.line, backgroundColor: full ? C.ink : 'transparent' }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 12, color: full ? C.paper : C.ink }}>{full ? '✕' : '⤢'}</Text>
          </Tap>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 6 }}>
        {supply > 0 ? (
          <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: C.ink, borderRadius: 12, overflow: 'hidden' }}>
            {(['price', 'mcap'] as const).map((md2) => (
              <Tap key={md2} onPress={() => { setMode(md2); setPick(null); setInk([]) }} accessibilityRole="button" accessibilityState={{ selected: mode === md2 }}
                style={{ paddingHorizontal: 8, paddingVertical: 3, backgroundColor: mode === md2 ? C.ink : 'transparent' }}>
                <Mono size={10} bold color={mode === md2 ? C.paper : C.ink}>{md2 === 'price' ? t('PREÇO') : t('MKT CAP')}</Mono>
              </Tap>
            ))}
          </View>
        ) : null}
        <Tap onPress={() => setOv(has('velas') ? ov.filter((x) => x !== 'velas') : [...ov, 'velas'])} accessibilityRole="button" accessibilityState={{ selected: has('velas') }}
          style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, borderWidth: 1, borderColor: C.ink, backgroundColor: has('velas') ? C.ink : 'transparent' }}>
          <Mono size={10} bold color={has('velas') ? C.paper : C.ink}>{t('Velas')}</Mono>
        </Tap>
        <View style={{ flex: 1 }} />
        {all.length > 10 ? (
          <>
            <Tap onPress={() => zoomTo(vis * 1.6)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Afastar')} disabled={vis >= all.length}
              style={{ width: 28, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: C.line }}>
              <Text style={{ fontFamily: F.sansBold, fontSize: 15, color: vis >= all.length ? C.line : C.ink }}>−</Text>
            </Tap>
            <Tap onPress={() => zoomTo(vis / 1.6)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Aproximar')} disabled={vis <= 10}
              style={{ width: 28, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: C.line }}>
              <Text style={{ fontFamily: F.sansBold, fontSize: 15, color: vis <= 10 ? C.line : C.ink }}>+</Text>
            </Tap>
            {panC > 0 ? (
              <Tap onPress={() => { setPan(0); setPick(null) }} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Voltar para agora')}
                style={{ paddingHorizontal: 8, height: 24, justifyContent: 'center', borderRadius: 12, backgroundColor: C.ink }}>
                <Mono size={10} bold color={C.paper}>{t('AGORA')} ▸</Mono>
              </Tap>
            ) : null}
          </>
        ) : null}
      </View>
      {line.length >= 2 ? (
        <>
          <View
            onLayout={(e) => (full ? setWFull : setW)(e.nativeEvent.layout.width)}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={gStart}
            onResponderMove={gMove}
            onResponderRelease={gEnd}
            onResponderTerminate={gEnd}
            style={{ height: H + VH + 4, marginTop: S.s }}
            accessibilityLabel={t('Gráfico de preço')}>
            {w > 0 ? (
              <Svg width={w} height={H + VH + 4}>
                {[0, 0.5, 1].map((f) => <Line key={f} x1={0} x2={pw} y1={8 + f * (H - 16)} y2={8 + f * (H - 16)} stroke={C.line} strokeDasharray="3 5" />)}
                {has('velas') ? (
                  line.map((x, i) => {
                    const up = x[4] >= x[1]
                    const bw = Math.max(1.5, (pw / line.length) * 0.62)
                    const cx = pts[i][0]
                    const top = yOf(Math.max(x[1], x[4]))
                    const bot = yOf(Math.min(x[1], x[4]))
                    return (
                      <SvgG key={'c' + x[0]}>
                        <Line x1={cx} x2={cx} y1={yOf(x[2])} y2={yOf(x[3])} stroke={up ? C.green : C.red} strokeWidth={1} />
                        <Rect x={cx - bw / 2} y={top} width={bw} height={Math.max(1, bot - top)} fill={up ? C.green : C.red} />
                      </SvgG>
                    )
                  })
                ) : (
                  <>
                    <Path d={`${path} L${pts[pts.length - 1][0]},${H} L0,${H} Z`} fill={col} opacity={0.1} />
                    <Path d={path} stroke={col} strokeWidth={2} fill="none" />
                  </>
                )}
                {e9 ? <Path d={pathOf(e9)} stroke={EMA9} strokeWidth={1.5} fill="none" /> : null}
                {e21 ? <Path d={pathOf(e21)} stroke={EMA21} strokeWidth={1.5} fill="none" /> : null}
                {vw ? <Path d={pathOf(vw)} stroke={VWAP} strokeWidth={1.5} strokeDasharray="5 3" fill="none" /> : null}
                {ich
                  ? ich.spanA.map((a, i) => {
                      const b = ich.spanB[i], a2 = ich.spanA[i + 1], b2 = ich.spanB[i + 1]
                      if (a == null || b == null || a2 == null || b2 == null || !pts[i + 1]) return null
                      const x1 = pts[i][0], x2 = pts[i + 1][0]
                      return <Polygon key={'k' + i} points={`${x1},${clampY(a)} ${x2},${clampY(a2)} ${x2},${clampY(b2)} ${x1},${clampY(b)}`} fill={a >= b ? C.green : C.red} opacity={0.16} />
                    })
                  : null}
                {ich ? <Path d={pathOf(ich.tenkan)} stroke={TENKAN} strokeWidth={1.3} fill="none" /> : null}
                {ich ? <Path d={pathOf(ich.kijun)} stroke={KIJUN} strokeWidth={1.3} fill="none" /> : null}
                {bb ? <Path d={pathOf(bb.up)} stroke={BOLL} strokeWidth={1} fill="none" /> : null}
                {bb ? <Path d={pathOf(bb.mid)} stroke={BOLL} strokeWidth={1} strokeDasharray="3 3" fill="none" /> : null}
                {bb ? <Path d={pathOf(bb.dn)} stroke={BOLL} strokeWidth={1} fill="none" /> : null}
                {rg ? <Path d={pathOf(rg.line)} stroke={C.ink} strokeWidth={1.2} fill="none" /> : null}
                {rg ? <Path d={pathOf(rg.up)} stroke={C.ink} strokeWidth={0.8} strokeDasharray="4 4" fill="none" /> : null}
                {rg ? <Path d={pathOf(rg.dn)} stroke={C.ink} strokeWidth={0.8} strokeDasharray="4 4" fill="none" /> : null}
                {pv ? (['R2', 'R1', 'P', 'S1', 'S2'] as const).map((key) => <Line key={key} x1={0} x2={pw} y1={clampY(pv[key])} y2={clampY(pv[key])} stroke={key === 'P' ? C.ink : key[0] === 'R' ? C.red : C.green} strokeWidth={0.9} strokeDasharray="8 3" />) : null}
                {fib ? fib.map((f) => <Line key={'f' + f.r} x1={0} x2={pw} y1={clampY(f.v)} y2={clampY(f.v)} stroke={FIB} strokeWidth={f.r === 0.618 || f.r === 0.5 ? 1.2 : 0.8} strokeDasharray="1 3" />) : null}
                {lv?.res != null ? <Line x1={0} x2={pw} y1={clampY(lv.res)} y2={clampY(lv.res)} stroke={C.red} strokeWidth={1} strokeDasharray="2 3" /> : null}
                {lv?.sup != null ? <Line x1={0} x2={pw} y1={clampY(lv.sup)} y2={clampY(lv.sup)} stroke={C.green} strokeWidth={1} strokeDasharray="2 3" /> : null}
                {line.map((x, i) => {
                  const bw = Math.max(1, pw / line.length - 1)
                  const bh = Math.max(1, (x[5] / vmax) * VH)
                  return <Rect key={x[0]} x={(i / line.length) * pw} y={H + 4 + VH - bh} width={bw} height={bh} fill={C.ink} opacity={i === pick ? 0.6 : 0.18} />
                })}
                {liqS != null && liqIn ? <Line x1={0} x2={pw} y1={yOf(liqS)} y2={yOf(liqS)} stroke={C.red} strokeWidth={1.5} strokeDasharray="6 4" /> : null}
                {marks.map((x, j) => {
                  const i = idxOf(x.ts)
                  const cx = pw * Math.max(0, Math.min(1, (x.ts - t0) / Math.max(1, t1 - t0)))
                  const cy = Math.max(10, pts[i][1] - 7)
                  const z = 3.5 + 4.5 * Math.sqrt(x.usd / smax)
                  return <Polygon key={j} points={`${cx - z},${cy - z} ${cx + z},${cy - z} ${cx},${cy + z * 0.6}`} fill={C.red} stroke={C.card} strokeWidth={1} opacity={pick == null || i === pick ? 0.95 : 0.35} />
                })}
                {ink.map((k, j) => (
                  <Path key={'ink' + j} d={k.reduce((a, v, i) => (i % 2 ? a + v.toFixed(1) : a + (i ? ' L' : 'M') + v.toFixed(1) + ','), '') + (k.length === 2 ? ` l0.1,0.1` : '')} stroke={C.red} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                ))}
                {sel ? (
                  <>
                    <Line x1={pts[pick!][0]} x2={pts[pick!][0]} y1={0} y2={H + VH + 4} stroke={C.ink} strokeWidth={1} />
                    <Circle cx={pts[pick!][0]} cy={pts[pick!][1]} r={4} fill={col} stroke={C.card} strokeWidth={1.5} />
                  </>
                ) : (
                  <Circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={3.5} fill={col} />
                )}
              </Svg>
            ) : null}
            {w > 0
              ? [hi, (hi + lo) / 2, lo].map((v, k) => (
                  <View key={k} pointerEvents="none" style={{ position: 'absolute', right: 0, width: G - 4, top: 8 + k * 0.5 * (H - 16) - 7 }}>
                    <Mono size={9} style={{ textAlign: 'right' }}>{axisV(v)}</Mono>
                  </View>
                ))
              : null}
            {w > 0 && !sel ? (
              <View pointerEvents="none" style={{ position: 'absolute', right: 0, width: G - 4, top: Math.max(0, Math.min(H - 16, pts[pts.length - 1][1] - 8)), backgroundColor: col, borderRadius: 6, paddingVertical: 1 }}>
                <Mono size={9} bold color={C.paper} style={{ textAlign: 'center' }}>{axisV(line[line.length - 1][4])}</Mono>
              </View>
            ) : null}
            {w > 0 && pv
              ? (['R2', 'R1', 'P', 'S1', 'S2'] as const).map((key) => (
                  <View key={'pl' + key} pointerEvents="none" style={{ position: 'absolute', left: pw - 22, top: Math.max(0, clampY(pv[key]) - 11) }}>
                    <Mono size={8.5} bold color={key === 'P' ? C.ink : key[0] === 'R' ? C.red : C.green}>{key}</Mono>
                  </View>
                ))
              : null}
            {w > 0 && fib
              ? fib.filter((f) => f.r > 0 && f.r < 1).map((f) => (
                  <View key={'fl' + f.r} pointerEvents="none" style={{ position: 'absolute', left: 2, top: Math.max(0, clampY(f.v) - 11) }}>
                    <Mono size={8.5} bold color={FIB}>{(f.r * 100).toLocaleString(loc(), { maximumFractionDigits: 1 })}%</Mono>
                  </View>
                ))
              : null}
            {w > 0 && liqP != null ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: 4, top: liqIn ? Math.max(0, yOf(liqS!) - 18) : liqS! < lo ? H - 18 : 0, backgroundColor: C.card, paddingHorizontal: 3 }}>
                <Mono size={9.5} bold color={C.red}>{liqIn ? '' : liqS! < lo ? '↓ ' : '↑ '}{t('{s} {L}× zerado em {p}', { s: side === 'long' ? 'LONG' : 'SHORT', L, p: price(liqP) })}</Mono>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 3, marginRight: 58 }}>
            <Mono size={9.5}>{when(line[0][0])}</Mono>
            <Mono size={9.5}>{when(line[line.length - 1][0])}</Mono>
          </View>
          {pen || ink.length ? (
            <View style={{ flexDirection: 'row', gap: S.m, alignItems: 'center', marginTop: 4 }}>
              <Mono size={10} color={C.red} bold style={{ flex: 1 }}>{saved ?? (pen ? t('✎ RABISQUE NO GRÁFICO') : '')}</Mono>
              {ink.length ? <Tap onPress={() => setInk(ink.slice(0, -1))} hitSlop={6}><Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink }}>{t('Desfazer')}</Text></Tap> : null}
              {ink.length ? <Tap onPress={() => setInk([])} hitSlop={6}><Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink }}>{t('Limpar')}</Text></Tap> : null}
              {ink.length ? <Tap onPress={() => savePrint(shot, setSaved)} hitSlop={6}><Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, textDecorationLine: 'underline' }}>{t('Guardar print')} ↓</Text></Tap> : null}
            </View>
          ) : null}
          <Mono size={10} color={sel ? C.ink : C.mute} bold={!!sel} style={{ marginTop: 2, textAlign: 'center' }}>
            {sel
              ? `${when(sel[0])} · A ${fmtV(sel[1])} · M ${fmtV(sel[2])} · m ${fmtV(sel[3])} · F ${fmtV(sel[4])} · ${t('vol. {v}', { v: usdShort(sel[5]) })}`
              : loading ? t('Buscando as velas…') : t('toque para ler · arraste para voltar no tempo · pinça para aproximar')}
          </Mono>
          {atPick.length ? (
            <View style={{ marginTop: 4 }}>
              {atPick.slice(0, 4).map((x, j) => (
                <Mono key={j} size={10.5} color={C.red} bold>▼ {t('{n}ª maior carteira ({a}) vendeu {v}', { n: x.rank, a: short(x.wallet), v: usdShort(x.usd) })}</Mono>
              ))}
            </View>
          ) : null}
          {marks.length ? (
            <Mono size={10.5} color={C.red} bold style={{ marginTop: 4 }}>
              ▼ {t('{k} das 10 maiores carteiras venderam {v} neste trecho', { k: sellers, v: usdShort(soldTotal) })}
            </Mono>
          ) : null}
        </>
      ) : (
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.mute, marginTop: S.s }}>{t('A CoinGecko ainda não tem o histórico de preço deste token.')}</Text>
      )}
    </View>
  )

  const sidePanel = (
    <View style={{ flex: wide ? 1 : undefined, marginTop: wide ? 0 : S.m }}>
      {lo24 != null && hi24 != null && hi24 > lo24 ? (
        <View style={{ marginBottom: S.s }}>
          <View style={{ height: 6, borderRadius: 999, backgroundColor: C.line, overflow: 'hidden' }}>
            <View style={{ height: 6, width: `${Math.round(((now - lo24) / (hi24 - lo24)) * 100)}%`, backgroundColor: ch24 != null && ch24 < 0 ? C.red : C.green }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 }}>
            <Mono size={10} color={C.ink} bold>{stable ? 'US$ ' + lo24.toLocaleString(loc(), { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : price(lo24)}</Mono>
            <Mono size={10}>{t('FAIXA DE 24 H')}</Mono>
            <Mono size={10} color={C.ink} bold>{stable ? 'US$ ' + hi24.toLocaleString(loc(), { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : price(hi24)}</Mono>
          </View>
        </View>
      ) : null}
      {stats.map((s, i) => (
        <View key={s.k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.s, paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
          <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, flexShrink: 1 }}>{s.k}</Text>
          <Text style={{ fontFamily: F.monoBold, fontSize: 13, color: s.hot ? C.red : C.ink }}>{s.v}</Text>
        </View>
      ))}
    </View>
  )

  const overlayChips = (row: boolean) => (
    <View style={{ flexDirection: 'row', flexWrap: row ? 'nowrap' : 'wrap', gap: 6, marginTop: 4 }}>
        {([['ema', 'EMA 9/21'], ['vwap', 'VWAP'], ['niveis', t('Suporte/resistência')], ['ichimoku', 'Ichimoku'], ['bollinger', 'Bollinger'], ['fib', 'Fibonacci'], ['reg', t('Regressão')], ['pivos', t('Pivôs')]] as [Overlay, string][]).map(([k, label]) => {
          const on = has(k)
          return (
            <Tap key={k} onPress={() => setOv(on ? ov.filter((x) => x !== k) : [...ov, k])} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: on ? C.ink : C.line, backgroundColor: on ? C.ink : 'transparent' }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: on ? C.paper : C.ink }}>{label}</Text>
            </Tap>
          )
        })}
      </View>
  )

  const toolsPanel = (
    <>
      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.m }}>{t('INDICADORES')}</Mono>
      {overlayChips(false)}
      {line.length > 2 ? (
        <View style={{ marginTop: 6, gap: 2 }}>
          {rs != null && !stable ? (
            <Mono size={10.5} bold color={rs >= 70 ? C.red : rs <= 30 ? C.green : C.ink}>
              RSI 14: {rs.toFixed(0)} · {rs >= 70 ? t('sobrecomprado: subiu rápido demais') : rs <= 30 ? t('sobrevendido: caiu rápido demais') : t('neutro')}
            </Mono>
          ) : null}
          {rg ? (
            <Mono size={10.5} bold>
              {t('Regressão')}: {rg.slopePct >= 0 ? '▲' : '▼'} {pct(Math.abs(rg.slopePct), 1)} {t('na janela')}
            </Mono>
          ) : null}
          {pv ? (
            <Mono size={10.5} bold>
              {t('Pivôs')}: P {fmtV(pv.P)} · <Text style={{ color: C.red }}>R1 {fmtV(pv.R1)}</Text> · <Text style={{ color: C.green }}>S1 {fmtV(pv.S1)}</Text>
            </Mono>
          ) : null}
          {md && !stable ? (
            <Mono size={10.5} bold color={md.hist >= 0 ? C.green : C.red}>
              MACD: {md.hist >= 0 ? t('linha acima do sinal: impulso de alta') : t('linha abaixo do sinal: impulso de baixa')}
            </Mono>
          ) : null}
          {has('ichimoku') && !(ich && ich.spanB.some((v) => v != null)) ? <Mono size={10.5}>{t('Ichimoku: a nuvem precisa de 78 velas; afaste o gráfico com a pinça.')}</Mono> : null}
          {ich && line.length ? (() => {
            const a = ich.spanA[ich.spanA.length - 1], b = ich.spanB[ich.spanB.length - 1], px = line[line.length - 1][4]
            if (a == null || b == null) return null
            return (
              <Mono size={10.5} bold color={px > Math.max(a, b) ? C.green : px < Math.min(a, b) ? C.red : C.ink}>
                Ichimoku: {px > Math.max(a, b) ? t('preço acima da nuvem: tendência de alta') : px < Math.min(a, b) ? t('preço abaixo da nuvem: tendência de baixa') : t('preço dentro da nuvem: indefinido')}
              </Mono>
            )
          })() : null}
          {bb && line.length && bb.up[bb.up.length - 1] != null ? (() => {
            const u = bb.up[bb.up.length - 1]!, d = bb.dn[bb.dn.length - 1]!, px = line[line.length - 1][4]
            return (
              <Mono size={10.5} bold color={BOLL}>
                Bollinger: {px >= u ? t('encostou na banda de cima: esticado') : px <= d ? t('encostou na banda de baixo: esticado para baixo') : t('dentro das bandas')} · {t('largura {p}', { p: pct((u - d) / ((u + d) / 2), 1) })}
              </Mono>
            )
          })() : null}
          {fib && fib.length ? <Mono size={10.5} bold color={FIB}>Fibonacci 61,8%: {price(fib[4].v)} · 50%: {price(fib[3].v)}</Mono> : null}
          {e9 && e21 && e9[e9.length - 1] != null && e21[e21.length - 1] != null ? (
            <Mono size={10.5} color={EMA9} bold>
              {e9[e9.length - 1]! >= e21[e21.length - 1]! ? t('EMA 9 acima da 21: força de alta no curto prazo') : t('EMA 9 abaixo da 21: força de baixa no curto prazo')}
            </Mono>
          ) : null}
          {vw ? (
            <Mono size={10.5} color={VWAP} bold>
              VWAP {price(vw[vw.length - 1])} · {line[line.length - 1][4] >= vw[vw.length - 1] ? t('preço acima: compradores no controle') : t('preço abaixo: vendedores no controle')}
            </Mono>
          ) : null}
          {lv ? (
            <Mono size={10.5} bold>
              <Text style={{ color: C.red }}>{t('Resistência')} {lv.res != null ? price(lv.res) : '—'}</Text> · <Text style={{ color: C.green }}>{t('Suporte')} {lv.sup != null ? price(lv.sup) : '—'}</Text>
            </Mono>
          ) : null}
        </View>
      ) : null}
      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.m }}>{t('SIMULADORES')}</Mono>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
        {([['long', t('Simular long')], ['short', t('Simular short')], ['pools', t('Ganho das pools')]] as const).filter(([k]) => !stable || k === 'pools').map(([k, label]) => (
          <Tap key={k} onPress={() => setTool(tool === k ? null : k)} accessibilityRole="button" accessibilityState={{ selected: tool === k }}
            style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: tool === k ? (k === 'long' ? C.green : k === 'short' ? C.red : C.ink) : C.line, backgroundColor: tool === k ? (k === 'long' ? C.green : k === 'short' ? C.red : C.ink) : 'transparent' }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: tool === k ? C.paper : C.ink }}>{k === 'long' ? '▲ ' : k === 'short' ? '▼ ' : '≋ '}{label}</Text>
          </Tap>
        ))}
      </View>
      {side ? (
        <View style={{ marginTop: S.s }}>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Mono size={10.5}>{t('ALAVANCAGEM')}</Mono>
            {[2, 5, 10, 20].map((k) => (
              <Tap key={k} onPress={() => setL(k)} accessibilityRole="button" accessibilityState={{ selected: k === L }}
                style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 9, borderWidth: 1, borderColor: k === L ? C.ink : C.line, backgroundColor: k === L ? C.ink : 'transparent' }}>
                <Mono size={11} bold color={k === L ? C.paper : C.ink}>{k}×</Mono>
              </Tap>
            ))}
          </View>
          <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: 6, lineHeight: 18 }}>
            {side === 'long'
              ? t('Um long de {L}× aberto agora em {a} é zerado se o preço cair {p}, para {b}. Cada 1% de alta vira {L}% de ganho; cada 1% de queda, {L}% de perda.', { L, a: price(now), p: pct(1 / L, 0), b: price(liqP!) })
              : t('Um short de {L}× aberto agora em {a} é zerado se o preço subir {p}, para {b}. Cada 1% de queda vira {L}% de ganho; cada 1% de alta, {L}% de perda.', { L, a: price(now), p: pct(1 / L, 0), b: price(liqP!) })}
            {hits != null && lm ? ' ' + t('Nos últimos {d} dias, uma aposta assim aberta no começo do dia teria sido zerada em {n} deles.', { d: lm.days, n: hits }) : ''}
          </Text>
          {leverageOf(r) ? <Leverage r={r} /> : <RiskReward r={r} />}
        </View>
      ) : null}
      {tool === 'pools' ? (
        <View style={{ marginTop: S.s }}>
          {[...(r.pools ?? [])].sort((a, b) => b.reserveUsd - a.reserveUsd).slice(0, 6).map((p, i) => (
            <View key={p.address} style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink }} numberOfLines={1}>{p.name}</Text>
                <Mono size={10}>{dexName(p.dex)} · {t('liquidez {v}', { v: usdShort(p.reserveUsd) })}</Mono>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: F.monoBold, fontSize: 13, color: C.ink }}>{p.reserveUsd > 0 ? (p.volume24h / p.reserveUsd >= 1 ? times(p.volume24h / p.reserveUsd) : pct(p.volume24h / p.reserveUsd, 0)) : '—'}</Text>
                <Mono size={10}>{t('giro 24 h')}</Mono>
              </View>
            </View>
          ))}
          <PoolYield r={r} />
        </View>
      ) : null}
    </>
  )

  return (
    <View style={{ marginTop: S.m, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: S.m }}>
      <View ref={full ? undefined : shot} collapsable={false} style={{ backgroundColor: C.card }}>
      <Mono size={TS.label}>{r.info?.symbol ? tick(r.info.symbol) + ' · ' : ''}{k === 1 ? t('COTAÇÃO') : t('MKT CAP')}{co?.rank ? ' · ' + t('Nº {n} EM VALOR DE MERCADO', { n: co.rank }) : ''}</Mono>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: S.s }}>
        <Text style={{ fontFamily: F.serif, fontSize: 32, color: C.ink, letterSpacing: -0.5 }}>{fmtV(shown)}</Text>
        {chg != null ? (
          <Text style={{ fontFamily: F.monoBold, fontSize: 15, color: col }}>
            {chg >= 0 ? '▲' : '▼'} {pct(Math.abs(chg), 1)}
          </Text>
        ) : null}
      </View>
      {full ? null : wide ? <View style={{ flexDirection: 'row', gap: S.l }}>{chart}{sidePanel}</View> : chart}
      </View>
      {full ? (
        <Modal visible onRequestClose={closeFull} supportedOrientations={['landscape', 'portrait']} animationType="fade">
          <View ref={shot} collapsable={false} onLayout={(e) => setHFull(e.nativeEvent.layout.height)} style={{ flex: 1, backgroundColor: C.card, paddingHorizontal: S.l, paddingTop: S.m }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s }}>
              <Mono size={11} bold color={C.ink}>{r.info?.symbol ? tick(r.info.symbol) : ''}</Mono>
              <Text style={{ fontFamily: F.serif, fontSize: 22, color: C.ink }}>{fmtV(shown)}</Text>
              {chg != null ? <Text style={{ fontFamily: F.monoBold, fontSize: 13, color: col }}>{chg >= 0 ? '▲' : '▼'} {pct(Math.abs(chg), 1)}</Text> : null}
            </View>
            {chart}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>{overlayChips(true)}</ScrollView>
          </View>
        </Modal>
      ) : null}
      {wide ? null : <>{toolsPanel}{sidePanel}</>}
      {wide ? toolsPanel : null}
      <Fine>
        {t('PREÇO E VOLUME DO GRÁFICO: MAIOR POOL ({p}, {d}) · NÚMEROS: COINGECKO', { p: r.mainPool?.name ?? '', d: dexName(r.mainPool?.dex ?? '').toUpperCase() })}
      </Fine>
    </View>
  )
}

/** Texto do post do gráfico: o token, o tempo do gráfico e a fonte. */
function postOf(r: TokenReport, range: string) {
  const sym = r.info?.symbol ? tick(r.info.symbol) : ''
  return t('{s} no gráfico de {r} · lido no Paper Trail · dados: @coingecko_api', { s: sym, r: range })
}

/**
 * Tira o print do gráfico (com os rabiscos). Sem texto: guarda na galeria do celular (se a permissão for negada,
 * abre o menu de compartilhar). Com texto: abre o X com a imagem.
 */
async function savePrint(ref: { current: any }, done: (m: string | null) => void, post?: string) {
  if (Platform.OS === 'web') {
    done(t('O print funciona no app do celular.'))
    return
  }
  try {
    const { captureRef } = require('react-native-view-shot')
    const uri: string = await captureRef(ref, { format: 'png', quality: 1, width: 1080, result: 'tmpfile' })
    const Share = require('react-native-share').default
    if (post) {
      const opts = { url: uri, type: 'image/png', message: post, failOnCancel: false }
      try {
        await Share.shareSingle({ ...opts, social: Share.Social.TWITTER })
      } catch {
        await Share.open(opts)
      }
      return
    }
    try {
      const ML = require('expo-media-library')
      const p = await ML.requestPermissionsAsync(true)
      if (p.granted) {
        await ML.saveToLibraryAsync(uri)
        done(t('PRINT GUARDADO NA GALERIA ✓'))
        return
      }
    } catch {}
    await Share.open({ url: uri, type: 'image/png', failOnCancel: false })
  } catch {
    done(t('Não deu para tirar o print agora.'))
  }
}
