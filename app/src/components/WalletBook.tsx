/**
 * O livro da carteira: a história do dinheiro da própria pessoa, em capítulos e com datas.
 * O que chegou (e o que chegou sem ela pedir), as trocas e onde foram feitas, a melhor e a pior tacada,
 * o que saiu e quanto custou em taxas. Fatos da blockchain (lidos pela Helius) e contas do Paper Trail
 * em dólar, com o preço do SOL de cada dia (CoinGecko). Toque num capítulo de token para abrir a ficha dele.
 */
import { Loading } from './Loading'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { short, tick, usdShort } from '../lib/analysis'
import { loadBook, rawSymbolOf, symbolOf, useAsync, type BookEvent } from '../lib/data'
import { loc, shortDate, t, tp } from '../lib/i18n'
import { C, F, S } from '../theme'
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg'
import { Lockup } from './Logo'
import { ShareCase } from './ShareCase'
import { CALC, FATO, Mono, SectionHead, Tap, Fine } from './ui'

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
const WSOL = 'So11111111111111111111111111111111111111112'
const SOURCE: Record<string, string> = { JUPITER: 'Jupiter', PUMP_FUN: 'pump.fun', PUMP_AMM: 'PumpSwap', RAYDIUM: 'Raydium', RAYDIUM_LAUNCHLAB: 'LaunchLab', ORCA: 'Orca', METEORA: 'Meteora', OKX_DEX_ROUTER: 'OKX', PHANTOM: 'Phantom' }
const srcName = (s: string) => SOURCE[s] ?? (s.startsWith('RAYDIUM') ? 'Raydium' : s.startsWith('METEORA') ? 'Meteora' : s.startsWith('ORCA') ? 'Orca' : t('sem app identificado'))
/** Nomes que golpistas copiam, com o endereço verdadeiro de cada um. */
const REAL: Record<string, string> = { USDC, USDT, SOL: WSOL, WSOL, JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' }
const isFake = (m: string) => {
  const sym = rawSymbolOf('solana', m).toUpperCase()
  return !!REAL[sym] && REAL[sym] !== m
}
const nameOf = (m: string) => rawSymbolOf('solana', m) + (isFake(m) ? ' ' + t('(falso)') : '')

type Line = { mark: string; text: string }
type Ch = { at: number; title: string; lines: Line[]; color?: string; token?: string }
type Pos = { mint: string; buyUsd: number; sellUsd: number; boughtAmt: number; soldAmt: number; n: number; last: number }

const dateOf = (ms: number) => {
  const d = new Date(ms)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return shortDate(d, sameYear)
}
const solTxt = (v: number) => `${v.toLocaleString(loc(), { maximumFractionDigits: v < 1 ? 3 : 2 })} SOL`

/** Monta os capítulos só com os eventos. `solAt` dá o preço do SOL em dólar no dia. */
export function bookChapters(ev: BookEvent[], more: boolean, solAt: (ms: number) => number, kept = 0) {
  const list: Ch[] = []
  const evs = [...ev].sort((a, b) => a[0] - b[0])
  if (!evs.length) return { list, verdict: null as null | { text: string; color: string }, stats: null }
  const first = evs[0][0] * 1000
  const lastAt = evs[evs.length - 1][0] * 1000
  const days = Math.max(1, Math.round((lastAt - first) / 86400_000))

  // 1. A primeira página
  list.push({
    at: first,
    title: t('A primeira página'),
    lines: [
      { mark: FATO, text: more ? t('{n} transações em {d} dias (as mais recentes; há mais antigas).', { n: evs.length, d: days }) : tp(evs.length, '{n} transação em {d} dias.', '{n} transações em {d} dias.', { d: days }) },
      ...(kept ? [{ mark: FATO, text: tp(kept, '{n} delas a rede já não mostra: estava guardada neste celular.', '{n} delas a rede já não mostra: estavam guardadas neste celular.') }] : []),
    ],
  })

  // Posições pelas trocas com dinheiro (USDC, USDT ou SOL) do outro lado.
  const pos = new Map<string, Pos>()
  const bought = new Set<string>()
  const bySrc = new Map<string, number>()
  const byDay = new Map<string, { n: number; at: number }>()
  const tradedN = new Map<string, number>()
  let swaps = 0
  let feeSol = 0
  for (const e of evs) {
    const [ts, kind, src, sol, fee, tokens] = e
    feeSol += fee
    if (kind !== 'swap') continue
    swaps++
    bySrc.set(srcName(src), (bySrc.get(srcName(src)) ?? 0) + 1)
    const day = new Date(ts * 1000).toDateString()
    byDay.set(day, { n: (byDay.get(day)?.n ?? 0) + 1, at: ts * 1000 })
    const px = solAt(ts * 1000)
    let cash = 0
    let hasCashToken = false
    const others: [string, number][] = []
    for (const [m, v] of tokens) {
      if (m === USDC || m === USDT) ((cash += v), (hasCashToken = true))
      else if (m === WSOL) ((cash += v * px), (hasCashToken = true))
      else others.push([m, v])
    }
    if (!hasCashToken || Math.abs(sol) > 0.005) cash += sol * px
    for (const [m, v] of others) {
      tradedN.set(m, (tradedN.get(m) ?? 0) + 1)
      if (v > 0) bought.add(m)
    }
    if (others.length !== 1 || Math.abs(cash) < 0.01) continue
    const [m, v] = others[0]
    const p = pos.get(m) ?? { mint: m, buyUsd: 0, sellUsd: 0, boughtAmt: 0, soldAmt: 0, n: 0, last: 0 }
    if (v > 0 && cash < 0) ((p.buyUsd += -cash), (p.boughtAmt += v))
    else if (v < 0 && cash > 0) ((p.sellUsd += cash), (p.soldAmt += -v))
    p.n++
    p.last = ts * 1000
    pos.set(m, p)
  }

  // 2. O que chegou
  const rec = evs.filter((e) => e[1] === 'receive')
  if (rec.length) {
    const sol = rec.reduce((s, e) => s + Math.max(0, e[3]), 0)
    const mints = new Set(rec.flatMap((e) => e[5].filter(([, v]) => v > 0).map(([m]) => m)))
    const unasked = [...mints].filter((m) => !bought.has(m) && m !== USDC && m !== USDT && m !== WSOL)
    const from = new Map<string, number>()
    for (const e of rec) if (e[6]) from.set(e[6], (from.get(e[6]) ?? 0) + 1)
    const top = [...from].sort((a, b) => b[1] - a[1])[0]
    const lines: Line[] = [{ mark: FATO, text: tp(rec.length, '{n} recebimento: {s} e {k} tokens diferentes.', '{n} recebimentos: {s} e {k} tokens diferentes.', { s: solTxt(sol), k: mints.size }) }]
    if (top && top[1] > 1) lines.push({ mark: FATO, text: t('Quem mais mandou: {a} ({n} vezes).', { a: short(top[0]), n: top[1] }) })
    if (unasked.length) lines.push({ mark: CALC, text: tp(unasked.length, '{n} token chegou sem você ter comprado ({s}). Pode ser airdrop ou propaganda: não abra links que venham com ele.', '{n} tokens chegaram sem você ter comprado ({s}). Podem ser airdrop ou propaganda: não abra links que venham com eles.', { s: unasked.slice(0, 3).map((m) => nameOf(m)).join(', ') }) })
    list.push({ at: rec[0][0] * 1000, title: t('O que chegou'), lines, color: unasked.length ? C.gold : undefined })
  }

  // 3. As trocas
  if (swaps) {
    const firstSwap = evs.find((e) => e[1] === 'swap')!
    const srcs = [...bySrc].sort((a, b) => b[1] - a[1]).slice(0, 3)
    const busiest = [...byDay.values()].sort((a, b) => b.n - a.n)[0]
    const most = [...tradedN].sort((a, b) => b[1] - a[1])[0]
    const lines: Line[] = [
      { mark: FATO, text: tp(swaps, '{n} troca. Onde: {w}.', '{n} trocas. Onde: {w}.', { w: srcs.map(([k, v]) => `${k} ${Math.round((v / swaps) * 100)}%`).join(' · ') }) },
    ]
    if (busiest && busiest.n > 2) lines.push({ mark: FATO, text: t('Dia mais agitado: {d}, com {n} trocas.', { d: dateOf(busiest.at).toLowerCase(), n: busiest.n }) })
    if (most && most[1] > 2) lines.push({ mark: FATO, text: t('Token mais negociado: {s} ({n} trocas).', { s: nameOf(most[0]), n: most[1] }) })
    list.push({ at: firstSwap[0] * 1000, title: t('As trocas'), lines, token: most && most[1] > 2 ? most[0] : undefined })
  }

  // 4 e 5. Melhor e pior tacada: ganho nas vendas pelo custo médio.
  const results = [...pos.values()]
    .filter((p) => p.boughtAmt > 0 && p.soldAmt > 0)
    .map((p) => {
      const sold = Math.min(p.soldAmt, p.boughtAmt)
      const cost = (p.buyUsd / p.boughtAmt) * sold
      const sellPart = p.sellUsd * (sold / p.soldAmt)
      return { ...p, cost, got: sellPart, r: sellPart - cost }
    })
    .filter((p) => p.cost >= 1)
  const best = [...results].sort((a, b) => b.r - a.r)[0]
  const worst = [...results].sort((a, b) => a.r - b.r)[0]
  if (best && best.r > 0)
    list.push({
      at: best.last,
      title: t('A melhor tacada'),
      color: C.green,
      token: best.mint,
      lines: [{ mark: CALC, text: t('+{r} em {s}: pagou {a} pela parte vendida e recebeu {b}.', { r: usdShort(best.r), s: nameOf(best.mint), a: usdShort(best.cost), b: usdShort(best.got) }) }],
    })
  if (worst && worst.r < 0)
    list.push({
      at: worst.last,
      title: t('A pior tacada'),
      color: C.red,
      token: worst.mint,
      lines: [{ mark: CALC, text: t('−{r} em {s}: pagou {a} pela parte vendida e recebeu {b}.', { r: usdShort(-worst.r), s: nameOf(worst.mint), a: usdShort(worst.cost), b: usdShort(worst.got) }) }],
    })

  // 6. O que saiu
  const sent = evs.filter((e) => e[1] === 'send')
  if (sent.length) {
    const sol = sent.reduce((s, e) => s + Math.max(0, -e[3]), 0)
    const to = new Map<string, number>()
    for (const e of sent) if (e[6]) to.set(e[6], (to.get(e[6]) ?? 0) + 1)
    const top = [...to].sort((a, b) => b[1] - a[1])[0]
    const sentMints = new Set(sent.flatMap((e) => e[5].filter(([, v]) => v < 0).map(([m]) => m)))
    const what = [sol >= 0.001 ? solTxt(sol) : '', sentMints.size ? tp(sentMints.size, '{n} token ({s})', '{n} tokens ({s})', { s: [...sentMints].slice(0, 3).map(nameOf).join(', ') }) : ''].filter(Boolean).join(' ' + t('e') + ' ')
    const lines: Line[] = [{ mark: FATO, text: tp(sent.length, '{n} envio: {s}.', '{n} envios: {s}.', { s: what || solTxt(0) }) }]
    if (top) lines.push({ mark: FATO, text: t('Para quem mais foi: {a} ({n} vezes).', { a: short(top[0]), n: top[1] }) })
    list.push({ at: sent[0][0] * 1000, title: t('O que saiu'), lines })
  }

  // Nomes copiados: tokens com nome de moeda conhecida, mas outro endereço.
  const fakes = new Map<string, number>()
  for (const e of evs) for (const [m] of e[5]) if (isFake(m) && !fakes.has(m)) fakes.set(m, e[0] * 1000)
  if (fakes.size) {
    const [m0, at0] = [...fakes][0]
    list.push({
      at: at0,
      title: t('Nomes copiados'),
      color: C.red,
      token: m0,
      lines: [...fakes.keys()].slice(0, 3).map((m) => ({ mark: FATO, text: t('O token {a} se chama {s}, mas não é o {s} verdadeiro: o endereço é outro. Confira antes de trocar.', { a: short(m), s: rawSymbolOf('solana', m) }) })),
    })
  }

  // 7. Limpeza e custos
  const burns = evs.filter((e) => e[1] === 'burn').length
  if (feeSol > 0 || burns) {
    const lines: Line[] = []
    if (feeSol > 0) lines.push({ mark: FATO, text: t('{s} em taxas de rede (≈ {u} hoje).', { s: solTxt(feeSol), u: usdShort(feeSol * solAt(Date.now())) }) })
    if (burns) lines.push({ mark: FATO, text: tp(burns, '{n} queima de token (limpeza da carteira).', '{n} queimas de token (limpeza da carteira).') })
    list.push({ at: lastAt, title: t('Os custos do caminho'), lines })
  }

  list.sort((a, b) => a.at - b.at)
  const total = results.reduce((s, p) => s + p.r, 0)
  const stats = {
    total,
    days,
    n: results.length,
    wins: results.filter((p) => p.r > 0).length,
    losses: results.filter((p) => p.r < 0).length,
    best: best && best.r > 0 ? { sym: symbolOf('solana', best.mint), r: best.r, mult: best.cost > 0 ? best.got / best.cost : 0 } : null,
  }
  const verdict = results.length
    ? {
        // Recorte do livro (só os tokens que ele viu comprar e vender na blockchain), dito como recorte:
        // o resultado geral da carteira, da CoinGecko, fica no topo da tela.
        text: t('Nos {n} tokens que o livro viu comprar e vender em {d} dias: {w} com lucro, {l} com prejuízo, saldo ≈ {v}.', {
          n: results.length,
          d: days,
          w: results.filter((p) => p.r > 0).length,
          l: results.filter((p) => p.r < 0).length,
          v: (total >= 0 ? '+' : '−') + usdShort(Math.abs(total)),
        }),
        color: total >= 0 ? C.green : C.red,
      }
    : { text: swaps ? t('Ainda não vendeu nada com dinheiro do outro lado nestes {d} dias.', { d: days }) : t('Nenhuma troca nestes {d} dias.', { d: days }), color: C.ink }
  return { list, verdict, stats }
}

export function WalletBook({ address }: { address: string }) {
  const router = useRouter()
  const [all, setAll] = useState(false)
  const [sharing, setSharing] = useState(false)
  const b = useAsync(() => loadBook(address), [address])
  if (b.loading)
    return (
      <View style={{ paddingVertical: S.l, alignItems: 'center' }}>
        <Loading size={44} lines={[t('Lendo seu histórico…'), t('Contando os ganhos…')]} />
      </View>
    )
  if (!b.data) return null
  const daily = b.data.solDaily
  const solAt = (ms: number) => {
    if (!daily.length) return 0
    let best = daily[daily.length - 1][1]
    for (const [d, p] of daily) if (d <= ms) best = p
    return best
  }
  const { list, verdict, stats } = bookChapters(b.data.events, b.data.more, solAt, b.data.kept)
  if (!list.length || !verdict) return null
  const shown = all ? list : []
  return (
    <View style={{ marginBottom: S.m }}>
      <SectionHead first title={t('O LIVRO DA CARTEIRA')} right={tp(list.length, '{n} CAPÍTULO', '{n} CAPÍTULOS')} />
      <View style={{ borderLeftWidth: 4, borderLeftColor: verdict.color, paddingLeft: S.s, marginBottom: S.s }}>
        <Mono size={10} color={verdict.color} bold>{t('RESUMO DO LIVRO')}</Mono>
        <Text style={{ fontFamily: F.serif, fontSize: 17, lineHeight: 23, color: C.ink }}>{verdict.text}</Text>
        {stats && stats.n ? (
          <Tap onPress={() => setSharing(true)} accessibilityRole="button" hitSlop={8} style={{ marginTop: 4, alignSelf: 'flex-start' }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>𝕏 {stats.total >= 0 ? t('Postar o ganho') : t('Postar o resultado')} ↗</Text>
          </Tap>
        ) : null}
      </View>
      {sharing && stats ? <ShareCase visible onClose={() => setSharing(false)} custom={{ node: <GainCard s={stats} />, post: gainPost(stats) }} /> : null}
      {shown.map((c, i) => (
        <Tap key={c.title + i} disabled={!c.token} onPress={() => c.token && router.push({ pathname: '/token/[addr]', params: { addr: c.token } })} style={{ flexDirection: 'row', gap: S.s }}>
          <View style={{ width: 54, alignItems: 'flex-end', paddingTop: 2 }}>
            <Mono size={9.5} color={C.ink} bold>{i > 0 && dateOf(shown[i - 1].at) === dateOf(c.at) ? '' : dateOf(c.at)}</Mono>
          </View>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 11, height: 11, borderRadius: 999, backgroundColor: c.color ?? C.ink, marginTop: 3 }} />
            {i < shown.length - 1 || !all ? <View style={{ flex: 1, width: 2, backgroundColor: C.line }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: S.m }}>
            <Text style={{ fontFamily: F.serifSemi, fontSize: 15.5, color: c.color ?? C.ink }}>{c.title}{c.token ? ' ›' : ''}</Text>
            {c.lines.map((l, j) => (
              <Text key={j} style={{ fontFamily: F.sans, fontSize: 13.5, lineHeight: 19, color: C.body, marginTop: 1 }}>
                {l.text}
              </Text>
            ))}
          </View>
        </Tap>
      ))}
      {list.length ? (
        <Tap onPress={() => setAll(!all)} accessibilityRole="button" style={{ paddingVertical: 6 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: C.ink, textDecorationLine: 'underline' }}>{all ? t('Mostrar menos') : t('Ler o livro inteiro ({n} capítulos)', { n: list.length })}</Text>
        </Tap>
      ) : null}
      <Fine>
        {t('O LIVRO É GUARDADO SÓ NESTE CELULAR E CRESCE A CADA VISITA: O QUE A REDE APAGA DA VITRINE CONTINUA AQUI.')}
        {b.data.keptSince ? ' ' + t('GUARDANDO DESDE {d}.', { d: dateOf(b.data.keptSince) }) : ''}
        {'\n\n' + t('✓ FATO DA BLOCKCHAIN (LIDO PELA HELIUS) · ≈ CONTA DO PAPER TRAIL EM DÓLAR, COM O PREÇO DO SOL DE CADA DIA (COINGECKO). GANHO PELO CUSTO MÉDIO DA PARTE VENDIDA.')}
      </Fine>
    </View>
  )
}

type GainStats = { total: number; days: number; n: number; wins: number; losses: number; best: { sym: string; r: number; mult: number } | null }
const signedUsd = (v: number) => (v >= 0 ? '+' : '−') + usdShort(Math.abs(v))

/** O texto do post: o resultado, a melhor tacada e o placar. Sem endereço da carteira. */
function gainPost(s: GainStats) {
  const lines = [
    t('📈 {v} nas vendas dos últimos {d} dias na Solana', { v: signedUsd(s.total), d: s.days }),
    s.best ? t('Melhor tacada: {v} em {s}{m}', { v: signedUsd(s.best.r), s: tick(s.best.sym), m: s.best.mult >= 1.5 ? ` (${s.best.mult.toLocaleString(loc(), { maximumFractionDigits: 1 })}×)` : '' }) : '',
    t('{w} acertos · {l} erros', { w: s.wins, l: s.losses }),
    '',
    t('Lido pelo Paper Trail · dados: @coingecko_api'),
  ]
  return lines.filter((x, i) => x || i === 3).join('\n')
}

/** A imagem do ganho: número grande, melhor tacada e placar. Formato 4:5. */
function GainCard({ s }: { s: GainStats }) {
  const [w, setW] = useState(0)
  const [h, setH] = useState(0)
  const up = s.total >= 0
  const col = up ? C.green : C.red
  const today = new Date().toLocaleDateString(loc(), { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')
  return (
    <View onLayout={(e) => { setW(e.nativeEvent.layout.width); setH(e.nativeEvent.layout.height) }} style={{ backgroundColor: C.paper, padding: 20, minHeight: w ? w * 1.25 : undefined, borderRadius: 12, overflow: 'hidden' }}>
      {w && h ? <Texture w={w} h={h} col={col} up={up} /> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Lockup size={22} />
        <Mono size={8.5} color={C.ink} bold style={{ letterSpacing: 1 }}>{today.toUpperCase()}</Mono>
      </View>
      <View style={{ height: 2, backgroundColor: C.ink, marginTop: 6 }} />
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Mono size={10} color={C.ink} bold style={{ letterSpacing: 1.2 }}>{t('NAS VENDAS DOS ÚLTIMOS {d} DIAS', { d: s.days })}</Mono>
        <Text style={{ fontFamily: F.serif, fontSize: 64, lineHeight: 72, color: col, letterSpacing: -2 }} numberOfLines={1} adjustsFontSizeToFit>{signedUsd(s.total)}</Text>
        {s.best ? (
          <View style={{ marginTop: 14, borderLeftWidth: 4, borderLeftColor: C.green, paddingLeft: 10 }}>
            <Mono size={9} bold>{t('MELHOR TACADA')}</Mono>
            <Text style={{ fontFamily: F.serif, fontSize: 26, color: C.ink }} numberOfLines={1} adjustsFontSizeToFit>
              {signedUsd(s.best.r)} <Text style={{ fontFamily: F.sansSemi, fontSize: 18 }}>{t('em')} {tick(s.best.sym)}</Text>
              {s.best.mult >= 1.5 ? <Text style={{ fontFamily: F.monoBold, fontSize: 16, color: C.green }}>  {s.best.mult.toLocaleString(loc(), { maximumFractionDigits: 1 })}×</Text> : null}
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 18, marginTop: 16 }}>
          <View>
            <Text style={{ fontFamily: F.serif, fontSize: 24, color: C.green }}>{s.wins}</Text>
            <Mono size={8.5}>{t('ACERTOS')}</Mono>
          </View>
          <View>
            <Text style={{ fontFamily: F.serif, fontSize: 24, color: C.red }}>{s.losses}</Text>
            <Mono size={8.5}>{t('ERROS')}</Mono>
          </View>
          <View>
            <Text style={{ fontFamily: F.serif, fontSize: 24, color: C.ink }}>{s.n}</Text>
            <Mono size={8.5}>{t('TOKENS VENDIDOS')}</Mono>
          </View>
        </View>
      </View>
      <View style={{ height: 1, backgroundColor: C.ink, marginTop: 8 }} />
      <Mono size={7.5} style={{ marginTop: 4 }}>✓ {t('BLOCKCHAIN SOLANA')} · ≈ {t('CONTA DO PAPER TRAIL, PREÇOS: COINGECKO API')}</Mono>
    </View>
  )
}

/** Fundo do card: grade de pontos de papel milimetrado e a trilha do preço, bem apagada. */
function Texture({ w, h, col, up }: { w: number; h: number; col: string; up: boolean }) {
  // uma trilha em degraus que sobe (ou desce) de um canto ao outro
  const n = 14
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const x = (i / n) * w
    const k = i / n
    const wob = Math.sin(i * 2.1) * 0.06 + Math.cos(i * 1.3) * 0.04
    const yk = up ? 0.88 - k * 0.62 + wob : 0.26 + k * 0.62 + wob
    return [x, yk * h]
  })
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${w},${h} L0,${h} Z`
  const last = pts[n - 2]
  return (
    <Svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Defs>
        <Pattern id="dots" width={12} height={12} patternUnits="userSpaceOnUse">
          <Circle cx={1.2} cy={1.2} r={0.9} fill={C.ink} opacity={0.13} />
        </Pattern>
        <Pattern id="hatch" width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <Rect width={1.2} height={7} fill={col} opacity={0.16} />
        </Pattern>
      </Defs>
      <Rect width={w} height={h} fill="url(#dots)" />
      <Path d={area} fill="url(#hatch)" />
      <Path d={line} stroke={col} strokeWidth={2.5} strokeOpacity={0.28} fill="none" strokeLinejoin="round" />
      <Circle cx={last[0]} cy={last[1]} r={5} fill={col} opacity={0.35} />
    </Svg>
  )
}
