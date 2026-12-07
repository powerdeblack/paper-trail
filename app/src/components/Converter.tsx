/**
 * Conversor: quantidade do token ⇄ qualquer moeda (real, dólar, euro, peso, SOL, BTC…), com o que importa ao lado:
 * quanto você recebe vendendo essa quantidade agora, pela liquidez da maior pool (modelo de pool x·y=k).
 * As cotações das moedas vêm da CoinGecko (preço do USDT em cada moeda). A moeda escolhida fica guardada.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { ScrollView, Text, TextInput, View } from 'react-native'
import { exitValueUsd } from '../lib/analysis'
import { cg } from '../lib/data'
import { getLang, loc, t } from '../lib/i18n'
import { C, F, S } from '../theme'
import { CALC, Mono, Tap } from './ui'

/** Moedas que dá para escolher, com o sinal de cada uma. Primeiro as do dia a dia, depois cripto. */
const CURS: [string, string][] = [
  ['usd', 'US$'], ['brl', 'R$'], ['eur', '€'], ['gbp', '£'], ['jpy', '¥'], ['ars', 'AR$'], ['mxn', 'MX$'],
  ['cop', 'COL$'], ['clp', 'CLP$'], ['pen', 'S/'], ['cad', 'CA$'], ['aud', 'A$'], ['chf', 'CHF'], ['inr', '₹'],
  ['cny', 'CN¥'], ['krw', '₩'], ['try', '₺'], ['ngn', '₦'], ['sol', '◎'], ['btc', '₿'], ['eth', 'Ξ'],
]
const SIGN = Object.fromEntries(CURS)
const KEY = 'papertrail.cur.v1'

let rates: Record<string, number> | null = null
let saved: string | null = null

/** Lê o número como o idioma escreve ("1.000,5" em português, "1,000.5" em inglês); com os dois sinais, o último é o decimal. */
function parse(s: string): number {
  let x = s.replace(/\s/g, '')
  if (!x) return 0
  const dec = (1.5).toLocaleString(loc()).charAt(1)
  const lc = x.lastIndexOf(','), ld = x.lastIndexOf('.')
  const d = lc >= 0 && ld >= 0 ? (lc > ld ? ',' : '.') : lc >= 0 ? (dec === ',' ? ',' : x.length - lc - 1 === 3 ? '' : ',') : ld >= 0 ? (dec === '.' ? '.' : x.length - ld - 1 === 3 || x.split('.').length > 2 ? '' : '.') : ''
  x = d ? x.split(d).map((p, i, all) => (i === all.length - 1 ? p : p.replace(/[.,]/g, ''))).join('.') : x.replace(/[.,]/g, '')
  const v = Number(x)
  return Number.isFinite(v) && v > 0 ? v : 0
}

/** Número para o campo: casas conforme o tamanho (cripto e centavos ganham mais casas). */
const fmt = (v: number) => (v ? v.toLocaleString(loc(), { maximumFractionDigits: v < 0.01 ? 8 : v < 1 ? 6 : v < 100 ? 4 : 2 }) : '')
/** Valor com o sinal da moeda e 4 dígitos que contam quando é pequeno. */
const money = (v: number, cur: string) => {
  const n = v >= 1000 ? v.toLocaleString(loc(), { maximumFractionDigits: 0 }) : v >= 1 ? v.toLocaleString(loc(), { maximumFractionDigits: 2 }) : v.toLocaleString(loc(), { maximumSignificantDigits: 4 })
  return `${SIGN[cur] ?? cur.toUpperCase()} ${n}`
}
/** Valores redondos para os atalhos, na escala da moeda (100, 1 mil… em dólar; 0,001, 0,01… em bitcoin). */
const shortcuts = (rate: number) => {
  const m = Math.pow(10, Math.floor(Math.log10(rate) + 0.05))
  return [100, 1000, 10000, 100000].map((x) => x * m)
}
/** Atalho curto: 100, 1 mil, 10 mil, 0,001. */
const compact = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString(loc(), { maximumFractionDigits: 0 })} ${t('mi')}` : v >= 1000 ? `${(v / 1000).toLocaleString(loc(), { maximumFractionDigits: 0 })} ${t('mil')}` : v.toLocaleString(loc(), { maximumFractionDigits: 8 }))

export function Converter({ symbol, price, reserveUsd }: { symbol: string; price: number; reserveUsd: number }) {
  const [cur, setCur] = useState(saved ?? (getLang() === 'pt' ? 'brl' : 'usd'))
  const [r, setR] = useState(rates)
  const [picking, setPicking] = useState(false)
  const rate = cur === 'usd' ? 1 : r?.[cur] ?? 0
  const live = rate > 0 ? cur : 'usd'
  const k = live === 'usd' ? 1 : rate
  const [qty, setQty] = useState(fmt(Math.round(100 / price) || 1))
  const [cash, setCash] = useState(fmt(100 * k))

  useEffect(() => {
    if (!saved) AsyncStorage.getItem(KEY).then((c) => { if (c && SIGN[c]) { saved = c; setCur(c) } }).catch(() => {})
    if (rates) return
    cg<any>(`/simple/price?ids=tether&vs_currencies=${CURS.map((c) => c[0]).join(',')}`)
      .then((x) => {
        const u = x?.tether?.usd || 1
        const out: Record<string, number> = {}
        for (const [c] of CURS) if (x?.tether?.[c] > 0) out[c] = x.tether[c] / u
        setR((rates = out))
      })
      .catch(() => {})
  }, [])

  // Trocar a moeda (ou chegar a cotação) refaz o campo do dinheiro a partir da quantidade do token.
  useEffect(() => {
    const q = parse(qty)
    setCash(q ? fmt(q * price * k) : '')
  }, [live, k])

  if (!(price > 0)) return null
  const usdValue = parse(cash) / k
  const exit = exitValueUsd(usdValue, reserveUsd)
  const loss = usdValue > 0 ? 1 - exit / usdValue : 0

  const fromQty = (s: string) => {
    setQty(s)
    const q = parse(s)
    setCash(q ? fmt(q * price * k) : '')
  }
  const fromCash = (s: string) => {
    setCash(s)
    const v = parse(s)
    setQty(v ? fmt(v / k / price) : '')
  }
  const choose = (c: string) => {
    saved = c
    setCur(c)
    setPicking(false)
    AsyncStorage.setItem(KEY, c).catch(() => {})
  }
  const val = parse(cash)

  return (
    <View style={{ marginTop: S.m, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 14, shadowColor: '#1B1A16', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Mono size={11} color={C.ink} bold style={{ letterSpacing: 1.2 }}>{t('CONVERSOR')}</Mono>
        <Mono size={9.5}>1 {symbol} = {money(price * k, live)}</Mono>
      </View>

      <View style={{ marginTop: S.s, borderWidth: 1.5, borderColor: C.ink, borderRadius: 10, overflow: 'hidden' }}>
        <Field value={qty} onChange={fromQty} label={t('Quantidade de {s}', { s: symbol })}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.mute }} numberOfLines={1}>{symbol}</Text>
        </Field>
        <View style={{ height: 1, backgroundColor: C.line }} />
        <Field value={cash} onChange={fromCash} label={t('Valor em {c}', { c: live.toUpperCase() })}>
          <Tap onPress={() => setPicking(!picking)} accessibilityRole="button" accessibilityLabel={t('Escolher a moeda')} hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: picking ? C.ink : C.paper }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: picking ? C.paper : C.ink }}>{live.toUpperCase()}</Text>
            <Text style={{ fontSize: 10, color: picking ? C.paper : C.ink }}>{picking ? '▴' : '▾'}</Text>
          </Tap>
        </Field>
      </View>

      {picking ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: S.s }} contentContainerStyle={{ gap: 6 }}>
          {CURS.filter(([c]) => c === 'usd' || r?.[c]).map(([c, sign]) => (
            <Tap key={c} onPress={() => choose(c)} accessibilityRole="button" accessibilityState={{ selected: c === live }}
              style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: c === live ? C.ink : C.line, backgroundColor: c === live ? C.ink : 'transparent' }}>
              <Text style={{ fontFamily: F.monoBold, fontSize: 11.5, color: c === live ? C.paper : C.ink }}>{sign} {c.toUpperCase()}</Text>
            </Tap>
          ))}
        </ScrollView>
      ) : (
        <View style={{ flexDirection: 'row', gap: 6, marginTop: S.s }}>
          {shortcuts(k).map((v) => {
            const on = Math.abs(val - v) < v * 1e-6
            return (
              <Tap key={v} onPress={() => fromCash(fmt(v))} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: on ? C.ink : C.line, backgroundColor: on ? C.ink : 'transparent' }}>
                <Text style={{ fontFamily: F.monoBold, fontSize: 11, color: on ? C.paper : C.ink }} numberOfLines={1}>{SIGN[live]} {compact(v)}</Text>
              </Tap>
            )
          })}
        </View>
      )}

      {usdValue > 0 ? (
        <View style={{ marginTop: S.m, paddingTop: S.s, borderTopWidth: 1, borderTopColor: C.line }}>
          <Mono size={9.5}>{CALC} {t('VENDENDO ISSO AGORA, VOCÊ RECEBE')}</Mono>
          <Text style={{ fontFamily: F.serif, fontSize: 26, color: C.ink }}>{money(exit * k, live)}</Text>
          <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: loss >= 0.05 ? C.red : C.body }}>
            {reserveUsd > 0
              ? loss < 0.001
                ? t('A pool aguenta: quase nada se perde na venda.')
                : t('{p} some na venda: a pool tem {l} de liquidez.', { p: (loss * 100).toLocaleString(loc(), { maximumFractionDigits: 1 }) + '%', l: money(reserveUsd * k, live) })
              : t('Sem pool com liquidez: não dá para vender agora.')}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

function Field({ value, onChange, label, children }: { value: string; onChange: (s: string) => void; label: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingHorizontal: 12, backgroundColor: C.card }}>
      <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" accessibilityLabel={label} placeholder="0" placeholderTextColor={C.mute}
        style={{ flex: 1, minWidth: 0, fontFamily: F.monoBold, fontSize: 17, color: C.ink, paddingVertical: 12 }} />
      {children}
    </View>
  )
}
