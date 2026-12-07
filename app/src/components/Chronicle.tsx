/**
 * A história do caso: o app conta, em capítulos e com datas, o que aconteceu com o token,
 * só com o que os dados mostram. Cada frase leva a marca de fato (✓, dado da CoinGecko) ou de
 * cálculo (≈, conta do Paper Trail). No fim, uma leitura do enredo — e nos dias de maior queda ou
 * alta, a notícia publicada no mesmo dia, para a pessoa ver se a história bate com o preço.
 */
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { block0, devMoves, devSellAfterGraduation, exitValueUsd, pct, price, reactionAfter, usdShort } from '../lib/analysis'
import { loadNews, type News } from '../lib/data'
import { loc, t, tp } from '../lib/i18n'
import { openProject } from '../lib/links'
import type { Candle, TokenReport } from '../lib/types'
import { C, F, S } from '../theme'
import { CALC, FATO, Mono, SectionHead, Tap } from './ui'

type Ch = { first?: boolean; at: number | null; title: string; lines: { mark: string; text: string }[]; color?: string; link?: { label: string; url: string } }

const DAY = 86400_000
const dateOf = (ms: number) => {
  const d = new Date(ms)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString(loc(), sameYear ? { day: '2-digit', month: 'short' } : { day: '2-digit', month: 'short', year: '2-digit' }).toUpperCase()
}
const span = (ms: number) => {
  const h = ms / 3600_000
  return h < 1 ? t('{n} min', { n: Math.max(1, Math.round(ms / 60_000)) }) : h < 48 ? t('{n} h', { n: Math.round(h) }) : t('{n} dias', { n: Math.round(h / 24) })
}

/** A narrativa, montada só com dados. */
export function chapters(r: TokenReport, token: string, news: News[]): { list: Ch[]; verdict: { text: string; color: string } } {
  const list: Ch[] = []
  const info = r.info
  const dev = info?.developer_address ?? null
  const liq = (r.pools ?? []).reduce((s, p) => s + p.reserveUsd, 0)
  const sym = info?.symbol ?? '?'

  // 1. Nascimento
  const curveStart = r.curveTrades?.length ? Math.min(...r.curveTrades.map((x) => Date.parse(x[1]))) : null
  const poolStart = (r.pools ?? []).map((p) => Date.parse(p.createdAt)).filter(Boolean)
  const born = curveStart ?? (poolStart.length ? Math.min(...poolStart) : null)
  const lp = info?.launchpad_details
  if (born) {
    const lines = [{ mark: FATO, text: lp ? t('{s} nasceu na pump.fun, há {d}.', { s: sym, d: span(Date.now() - born) }) : t('A primeira pool de {s} foi criada há {d}.', { s: sym, d: span(Date.now() - born) }) }]
    if (r.coin?.rank) lines.push({ mark: FATO, text: t('Hoje está listado na CoinGecko, na posição #{n} por valor de mercado.', { n: r.coin.rank }) })
    list.push({ first: true, at: born, title: t('O nascimento'), lines })
  }

  // 2. Os primeiros compradores
  const b0 = block0(r.curveTrades ?? [], dev)
  if (b0 && b0.buyers.length) {
    const lines = [{ mark: FATO, text: tp(b0.buyers.length, '{n} carteira comprou no mesmo bloco da criação, com {v}.', '{n} carteiras compraram no mesmo bloco da criação, somando {v}.', { v: usdShort(b0.totalUsd) }) }]
    if (b0.devJoined) lines.push({ mark: FATO, text: t('O próprio criador estava entre elas.') })
    if (b0.soldLater) lines.push({ mark: FATO, text: t('{a} delas já venderam.', { a: b0.soldLater }) })
    list.push({ at: born, title: t('Os primeiros a chegar'), lines, color: b0.soldLater >= b0.buyers.length / 2 ? C.gold : undefined })
  }

  // 3. A graduação
  const moves = devMoves(r.devTrades ?? [], token)
  if (lp?.completed && lp.completed_at) {
    const g = Date.parse(lp.completed_at)
    const lines = [{ mark: FATO, text: born ? t('Completou a curva e foi para a PumpSwap {d} depois de nascer.', { d: span(g - born) }) : t('Completou a curva e foi para a PumpSwap.') }]
    const ds = devSellAfterGraduation(moves, lp.completed_at)
    if (ds) lines.push({ mark: FATO, text: t('O criador vendeu {v} só {d} depois da graduação.', { v: usdShort(ds.usd), d: span(ds.seconds * 1000) }) })
    list.push({ at: g, title: t('A graduação'), lines, color: ds && ds.seconds < 3600 ? C.red : undefined })
  } else if (lp && !lp.completed) {
    list.push({ at: null, title: t('Ainda na curva'), lines: [{ mark: FATO, text: t('Completou {p}% da curva da pump.fun. Enquanto não gradua, a liquidez é a própria curva.', { p: Math.round(lp.graduation_percentage ?? 0) }) }] })
  }

  // 4. O pico e a queda
  const candles: Candle[] = (r.candles?.length ?? 0) >= 3 ? r.candles! : r.hourly ?? []
  const now = r.market?.price ?? (candles.length ? candles[candles.length - 1][4] : null)
  let fromPeak: number | null = null
  if (r.coin?.ath && r.coin.athDate && now) {
    fromPeak = now / r.coin.ath - 1
    list.push({ at: Date.parse(r.coin.athDate), title: t('O pico'), lines: [{ mark: FATO, text: t('O preço máximo da história foi {p}. Hoje está {c} abaixo.', { p: price(r.coin.ath), c: pct(Math.abs(fromPeak), 0) }) }], color: fromPeak <= -0.8 ? C.red : undefined })
  } else if (candles.length >= 3 && now) {
    const top = candles.reduce((a, b) => (b[2] > a[2] ? b : a))
    fromPeak = now / top[2] - 1
    list.push({ at: top[0] * 1000, title: t('O pico'), lines: [{ mark: FATO, text: t('O preço mais alto no histórico da maior pool foi {p}. Hoje está {c} abaixo.', { p: price(top[2]), c: pct(Math.abs(fromPeak), 0) }) }], color: fromPeak <= -0.8 ? C.red : undefined })
  }

  // 5. Os dias que mudaram a história (maior queda e maior alta diária), com a notícia do mesmo dia
  const daily = (r.candles ?? []).slice(-30)
  if (daily.length >= 5) {
    const ch = daily.map((c) => ({ c, d: c[1] ? c[4] / c[1] - 1 : 0 }))
    const worst = ch.reduce((a, b) => (b.d < a.d ? b : a))
    const best = ch.reduce((a, b) => (b.d > a.d ? b : a))
    for (const [x, kind] of [[worst, 'down'], [best, 'up']] as const) {
      if (kind === 'down' ? x.d > -0.15 : x.d < 0.2) continue
      const at = x.c[0] * 1000
      const n = news.find((y) => y.related <= 3 && !y.ad && y.at >= at - 1.5 * DAY && y.at <= at + DAY)
      const lines = [{ mark: FATO, text: kind === 'down' ? t('Caiu {c} num dia, com {v} negociados na maior pool.', { c: pct(-x.d, 0), v: usdShort(x.c[5]) }) : t('Subiu {c} num dia, com {v} negociados na maior pool.', { c: pct(x.d, 0), v: usdShort(x.c[5]) }) }]
      lines.push(n ? { mark: FATO, text: (n.at < at ? t('Na véspera, saiu: “{h}” ({s}).', { h: n.title, s: n.source }) : t('No mesmo dia, saiu: “{h}” ({s}).', { h: n.title, s: n.source })) } : { mark: CALC, text: t('Nenhuma notícia sobre o token nesse dia nem na véspera: o movimento veio de dentro do mercado.') })
      list.push({ at, title: kind === 'down' ? t('O dia da maior queda') : t('O dia da maior alta'), lines, color: kind === 'down' ? C.red : C.green, link: n ? { label: n.source, url: n.url } : undefined })
    }
  }

  // 6. Notícias × preço: cruza cada notícia com o que o preço fez nas 24 h seguintes.
  const main = news.filter((y) => y.related <= 3 && !y.ad)
  const reacted = main.map((y) => ({ y, d: reactionAfter(y.at, r.hourly, r.candles) })).filter((x): x is { y: News; d: number } => x.d != null)
  if (reacted.length >= 2) {
    const big = reacted.reduce((a, b) => (Math.abs(b.d) > Math.abs(a.d) ? b : a))
    if (Math.abs(big.d) >= 0.08)
      list.push({
        at: big.y.at,
        title: t('A notícia que mais mexeu no preço'),
        lines: [
          { mark: FATO, text: `“${big.y.title}” (${big.y.source}).` },
          { mark: CALC, text: big.d >= 0 ? t('Nas 24 h seguintes, o preço subiu {c}.', { c: pct(big.d, 0) }) : t('Nas 24 h seguintes, o preço caiu {c}.', { c: pct(-big.d, 0) }) },
          { mark: CALC, text: t('Das {n} notícias sobre o token, {k} foram seguidas de um movimento maior que 5%.', { n: reacted.length, k: reacted.filter((x) => Math.abs(x.d) > 0.05).length }) },
        ],
        color: big.d >= 0 ? C.green : C.red,
        link: { label: big.y.source, url: big.y.url },
      })
    else
      list.push({ at: Date.now() - 1, title: t('Notícias que não mexeram'), lines: [{ mark: CALC, text: t('Nenhuma das {n} notícias sobre o token foi seguida de um movimento maior que 8% em 24 h: o preço anda com o mercado, não com as manchetes.', { n: reacted.length }) }] })
  }

  // 7. O criador
  const put = moves.filter((m) => m.kind === 'buy').reduce((s, m) => s + m.usd, 0)
  const took = moves.filter((m) => m.kind === 'sell').reduce((s, m) => s + m.usd, 0)
  const dh = parseFloat(info?.developer_holding_percentage ?? '')
  const devOut = took >= 1000 && took > put * 2
  if (dev) {
    const lines: Ch['lines'] = []
    if (put || took) lines.push({ mark: FATO, text: t('Pôs {a} e tirou {b} na carteira que criou o token.', { a: usdShort(put), b: usdShort(took) }) })
    else lines.push({ mark: FATO, text: t('Não aparece comprando nem vendendo nas negociações recentes da carteira de criação.') })
    if (dh >= 0) lines.push({ mark: FATO, text: dh >= 1 ? t('Ainda guarda {p}% do total.', { p: dh.toLocaleString(loc(), { maximumFractionDigits: 1 }) }) : t('Não guarda quase nada do token.') })
    const last = moves.length ? Date.parse(moves[moves.length - 1].ts) : null
    list.push({ at: last, title: t('O que o criador fez'), lines, color: devOut ? C.red : undefined })
  }

  // 7. Quem manda hoje
  const top10 = parseFloat(info?.holders?.distribution_percentage?.top_10 ?? '')
  if (info?.holders?.count || top10) {
    const lines: Ch['lines'] = []
    if (info?.holders?.count) lines.push({ mark: FATO, text: tp(info.holders.count, '{n} carteira tem o token.', '{n} carteiras têm o token.') })
    if (top10) lines.push({ mark: FATO, text: t('As 10 maiores (incluindo pools e cofres) têm {p}%.', { p: top10.toLocaleString(loc(), { maximumFractionDigits: 1 }) }) })
    list.push({ at: Date.now(), title: t('Quem manda hoje'), lines })
  }

  // 8. Hoje: dá para sair?
  if (liq) {
    const cost = 1 - exitValueUsd(1000, liq) / 1000
    list.push({ at: Date.now(), title: t('A porta de saída'), lines: [{ mark: CALC, text: t('Há {l} nas pools. Vender {v} agora custa {c} do valor.', { l: usdShort(liq), v: usdShort(1000), c: cost < 0.001 ? t('menos de 0,1%') : pct(cost, 1) }) }], color: cost >= 0.1 ? C.red : undefined })
  }

  list.sort((a, b) => (a.first ? -Infinity : a.at ?? Date.now() - 2) - (b.first ? -Infinity : b.at ?? Date.now() - 2))

  // A leitura do enredo
  const verdict =
    devOut && fromPeak != null && fromPeak <= -0.7
      ? { text: t('Enredo de lançamento e abandono: quem criou já tirou o dinheiro e o preço não voltou.'), color: C.red }
      : devOut
        ? { text: t('O criador já tirou bem mais do que pôs. O resto da história depende de quem ficou.'), color: C.red }
        : fromPeak != null && fromPeak <= -0.8
          ? { text: t('Caiu muito desde o pico, mas os dados não mostram o criador saindo: queda de mercado, não necessariamente golpe.'), color: C.gold }
          : liq && 1 - exitValueUsd(1000, liq) / 1000 >= 0.2
            ? { text: t('A porta de saída é estreita: com só {l} nas pools, qualquer venda grande derruba o preço. Nesta história, ganha quem sai primeiro.', { l: usdShort(liq) }), color: C.red }
          : top10 >= 60 && (info?.holders?.count ?? 0) < 2000
            ? { text: t('Poucas mãos seguram o token: as 10 maiores têm {p}% e são só {n} carteiras ao todo. O próximo capítulo depende delas.', { p: Math.round(top10), n: info?.holders?.count ?? 0 }), color: C.gold }
          : b0 && b0.buyers.length >= 5 && b0.soldLater === b0.buyers.length
            ? { text: t('Todo o bloco do lançamento já saiu. Quem compra agora compra de quem chegou depois.'), color: C.gold }
            : { text: t('Os dados não contam uma história de golpe. Isso não é garantia: é a ausência dos sinais que o Paper Trail sabe ler.'), color: C.green }
  return { list, verdict }
}

export function Chronicle({ r, token }: { r: TokenReport; token: string }) {
  const [news, setNews] = useState<News[]>([])
  const [all, setAll] = useState(false)
  useEffect(() => {
    let live = true
    if (r.coin?.id) loadNews(r.coin.id).then((x) => live && setNews(x))
    return () => {
      live = false
    }
  }, [r.coin?.id])
  const { list, verdict } = chapters(r, token, news)
  if (list.length < 2) return null
  const shown = all ? list : list.slice(0, 3)
  return (
    <View style={{ marginBottom: S.l }}>
      <SectionHead title={t('O LIVRO DOS FATOS')} right={tp(list.length, '{n} CAPÍTULO', '{n} CAPÍTULOS')} />
      <View style={{ borderLeftWidth: 4, borderLeftColor: verdict.color, paddingLeft: S.s, marginBottom: S.s }}>
        <Mono size={10} color={verdict.color} bold>{CALC} {t('LEITURA DO ENREDO')}</Mono>
        <Text style={{ fontFamily: F.serif, fontSize: 17, lineHeight: 23, color: C.ink }}>{verdict.text}</Text>
      </View>
      {shown.map((c, i) => (
        <View key={c.title + i} style={{ flexDirection: 'row', gap: S.s }}>
          <View style={{ width: 54, alignItems: 'flex-end', paddingTop: 2 }}>
            <Mono size={9.5} color={C.ink} bold>{c.at ? (Date.now() - c.at < 3600_000 ? t('HOJE') : dateOf(c.at)) : '—'}</Mono>
          </View>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: c.color ?? C.ink, marginTop: 3 }} />
            {i < shown.length - 1 || !all ? <View style={{ flex: 1, width: 2, backgroundColor: C.line }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: S.m }}>
            <Text style={{ fontFamily: F.serifSemi, fontSize: 15.5, color: c.color ?? C.ink }}>{c.title}</Text>
            {c.lines.map((l, j) => (
              <Text key={j} style={{ fontFamily: F.sans, fontSize: 13.5, lineHeight: 19, color: C.body, marginTop: 1 }}>
                <Text style={{ color: l.mark === FATO ? C.green : C.gold }}>{l.mark} </Text>
                {l.text}
              </Text>
            ))}
            {c.link ? (
              <Tap onPress={() => openProject(c.link!.url)} accessibilityRole="link" style={{ marginTop: 2 }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.red, textDecorationLine: 'underline' }}>{t('Ler a notícia')} ({c.link.label}) ↗</Text>
              </Tap>
            ) : null}
          </View>
        </View>
      ))}
      {list.length > 3 ? (
        <Tap onPress={() => setAll(!all)} accessibilityRole="button" style={{ paddingVertical: 6 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: C.red }}>{all ? t('Mostrar menos') : t('Ler a história inteira ({n} capítulos)', { n: list.length })}</Text>
        </Tap>
      ) : null}
      <Mono size={9.5} style={{ marginTop: S.xs }}>{t('HISTÓRIA ESCRITA PELO PAPER TRAIL SÓ COM DADOS: ✓ FATO DA COINGECKO · ≈ CONTA NOSSA. A LEITURA DO ENREDO É UMA INTERPRETAÇÃO, NÃO UMA ACUSAÇÃO.')}</Mono>
    </View>
  )
}
