/**
 * Quadro do caso: a investigação de um token numa página só. Cada sinal que o Paper Trail achou vira
 * uma evidência numerada, com os pontos que soma ao nível de atenção e o próximo passo para investigar.
 * O nível é a soma dos pontos, à vista: não é acusação nem recomendação.
 */
import { useState } from 'react'
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg'
import { Text, View } from 'react-native'
import { block0, devMoves, devSellAfterGraduation, pct, short, usdShort } from '../lib/analysis'
import { loc, t } from '../lib/i18n'
import type { TokenReport, Trade } from '../lib/types'
import { C, F, S, TS } from '../theme'
import { issuanceLines, kindNote, kindOf, leverageOf, pegOf, power, supplyOf } from './Anatomy'
import { useKinds } from '../lib/kinds'
import { Explain, type Term } from './Explain'
import { flowOf } from './FlowReading'
import { lineOf, times, turnoverOf } from './TokenPeriod'
import { tokenUrl, xLength } from '../lib/links'
import { ShareCase } from './ShareCase'
import { CALC, FATO, Link, Mono, Stamp, Tap } from './ui'

type Ev = { id: string; pts: number; color: string; title: string; fact: string; term?: Term; rows?: { address: string; v: string; share: string }[]; bars?: { label: string; p: number; color: string }[]; next?: { label: string; wallets: string[]; title: string } }

export function Summary({ r, days, trades, spanH, token, onInvestigate }: { r: TokenReport; days: number; trades: Trade[]; spanH?: number | null; token: string; onInvestigate?: (wallets: string[], title: string) => void }) {
  const ev: Ev[] = []
  const [sharing, setSharing] = useState(false)
  const h = (r.holders ?? []).slice(0, 10)
  const kinds = useKinds(h.map((x) => x.address), Object.fromEntries(h.map((x) => [x.address, x.label])))
  const dev = r.info?.developer_address ?? null

  // Peso proporcional ao tamanho: 1 = vale olhar, 2 = forte, 3 = muito forte. Cada título já diz o número.
  const tier = (x: number, a: number, b: number, c: number) => (x >= c ? 3 : x >= b ? 2 : x >= a ? 1 : 0)
  const liq = (r.pools ?? []).reduce((s, p) => s + p.reserveUsd, 0)
  const ofPool = (v: number) => (liq ? ' ' + t('Isso é {p} do dinheiro que está hoje na pool ({l}).', { p: pct(v / liq, v / liq < 0.1 ? 1 : 0), l: usdShort(liq) }) : '')
  const kind = kindOf(r)

  // Criador: o peso vem do quanto a venda pesa na pool, não do simples fato de vender.
  const moves = devMoves(r.devTrades ?? [], token)
  const dsell = devSellAfterGraduation(moves, r.info?.launchpad_details?.completed_at ?? undefined)
  const devSold = moves.filter((m) => m.kind === 'sell').reduce((s, m) => s + m.usd, 0)
  const devBought = moves.filter((m) => m.kind === 'buy').reduce((s, m) => s + m.usd, 0)
  const devNext = dev ? { label: t('Investigar o criador'), wallets: [dev], title: t('O criador do token') } : undefined
  const devShare = (v: number) => (liq ? v / liq : 0)
  if (dev && dsell && dsell.seconds < 3600 && dsell.usd >= 100)
    ev.push({ id: 'devgrad', pts: Math.max(1, tier(devShare(dsell.usd), 0.005, 0.02, 0.1)), color: C.red, term: 'graduar', title: t('O criador vendeu {v} {n} depois de graduar', { v: usdShort(dsell.usd), n: dsell.seconds < 120 ? t('{n} s', { n: dsell.seconds }) : t('{n} min', { n: Math.round(dsell.seconds / 60) }) }), fact: t('Vender logo que o token sai da curva e ganha pool é o padrão de quem lançou para sair.') + ofPool(dsell.usd), next: devNext })
  else if (dev && devSold >= 1000 && devSold >= devBought * 3) {
    const firstBuy = moves.find((m) => m.kind === 'buy')
    const firstSell = moves.find((m) => m.kind === 'sell')
    const mins = firstBuy && firstSell ? Math.max(0, Math.round((Date.parse(firstSell.ts) - Date.parse(firstBuy.ts)) / 60000)) : null
    ev.push({ id: 'devexit', pts: Math.max(1, tier(devShare(devSold - devBought), 0.005, 0.02, 0.1)), color: C.red, title: devBought > 0 ? t('O criador pôs {a} e tirou {b}', { a: usdShort(devBought), b: usdShort(devSold) }) : t('O criador tirou {b} sem comprar', { b: usdShort(devSold) }), fact: (mins != null && mins <= 120 ? (mins < 1 ? t('A primeira venda veio em menos de 1 minuto.') : t('A primeira venda veio {n} min depois da primeira compra.', { n: mins })) : t('Saiu com muito mais do que pôs.')) + ofPool(devSold - devBought), next: devNext })
  } else if (dev && devSold >= 100)
    ev.push({ id: 'devsold', pts: tier(devShare(devSold), 0.01, 0.05, 0.2), color: C.gold, title: t('O criador vendeu {v}', { v: usdShort(devSold) }), fact: t('Comprou {a} e vendeu {b} no que foi visto.', { a: usdShort(devBought), b: usdShort(devSold) }) + ofPool(devSold), next: devNext })
  const dh = parseFloat(r.info?.developer_holding_percentage ?? '')
  if (dev && dh >= 5) ev.push({ id: 'devhold', pts: tier(dh, 5, 20, 50), color: C.gold, title: t('O criador ainda tem {p}% do total', { p: dh.toLocaleString(loc(), { maximumFractionDigits: 1 }) }), fact: t('Se ele vender, o preço sente.') + (liq && r.market?.price && r.market.supply ? ' ' + t('A parte dele vale {v}, {k} o dinheiro da pool.', { v: usdShort((dh / 100) * r.market.supply * r.market.price), k: times(((dh / 100) * r.market.supply * r.market.price) / liq) }) : ''), next: devNext })

  // Poderes do criador e oferta (tokenomics da CoinGecko)
  if (power(r.info?.is_honeypot) === 'yes') ev.push({ id: 'honeypot', pts: 3, color: C.red, term: 'honeypot', title: t('Marcado como honeypot'), fact: t('A CoinGecko indica que quem compra não consegue vender.') })
  const peg = pegOf(r)
  if (peg && Math.abs(peg.off) >= 0.01)
    ev.push({ id: 'peg', pts: 3, color: C.red, title: t('Stablecoin vale {p}, não US$ 1', { p: '$' + peg.price.toFixed(3) }), fact: t('O mercado duvida que dê para resgatar 1 por 1.') })
  else if (peg && Math.abs(peg.off) >= 0.003)
    ev.push({ id: 'pegwobble', pts: 0, color: C.gold, title: t('Paridade balançando'), fact: t('Vale {p} em vez de US$ 1.', { p: '$' + peg.price.toFixed(4) }) })
  if (kind) {
    // Emissor ou protocolo: criar e queimar é o funcionamento. O congelamento da stablecoin vira aviso, não ponto.
    const note = kindNote(r)
    if (note) ev.push({ id: 'kind', pts: 0, color: C.gold, term: power(r.info?.freeze_authority) === 'yes' ? 'freeze' : 'mint', title: kind === 'stable' ? (power(r.info?.freeze_authority) === 'yes' ? t('O emissor pode congelar carteiras') : t('Stablecoin com emissor')) : kind === 'staked' ? t('Token de staking') : t('Token embrulhado'), fact: note })
  }
  if (!kind && power(r.info?.mint_authority) === 'yes') ev.push({ id: 'mint', pts: 2, color: C.red, term: 'mint', title: t('O criador pode fabricar mais tokens'), fact: t('A autoridade de criação (mint) não foi renunciada: a oferta pode crescer a qualquer momento.') })
  if (!kind && power(r.info?.freeze_authority) === 'yes') ev.push({ id: 'freeze', pts: 2, color: C.red, term: 'freeze', title: t('Carteiras podem ser congeladas'), fact: t('A autoridade de congelamento (freeze) está ativa: o token pode ser travado na carteira de quem tem.') })
  const sup = supplyOf(r)
  const is = issuanceLines(r)
  if (!kind && sup && sup.share < 0.5)
    ev.push({
      id: 'supply',
      pts: sup.share < 0.2 ? 2 : 1,
      color: C.gold,
      term: 'fdv',
      title: t('Só {p} da oferta circula', { p: pct(sup.share, 0) }),
      fact:
        is.capLine +
        (is.rateLine ? ' ' + is.rateLine + (is.flat ? ' ' + t('O resto está travado e pode ser liberado depois.') : '') : ' ' + t('O resto pode entrar no mercado depois.')),
    })
  if (kind) {
    // oferta segue depósitos e resgates: sem evidência de emissão
  } else if (is.rate30 != null && is.rate30 >= 0.05)
    ev.push({ id: 'issue', pts: tier(is.rate30, 0.05, 0.2, 0.5), color: C.red, title: t('A oferta cresceu {p} em 30 dias', { p: pct(is.rate30, 0) }), fact: (is.rateLine ?? '') + ' ' + t('Mais tokens no mercado dividem o mesmo valor.') })
  else if (is.cap === 'infinite' && !(sup && sup.share < 0.5)) ev.push({ id: 'nocap', pts: 0, color: C.gold, title: t('Emissão sem teto'), fact: is.capLine + (is.rateLine ? ' ' + is.rateLine : '') })

  // Bloco 0
  const b0 = block0(r.curveTrades ?? [], dev)
  if (b0 && b0.buyers.length >= 3 && b0.soldLater >= b0.buyers.length / 2)
    ev.push({ id: 'block0', pts: b0.buyers.length >= 5 && b0.soldLater === b0.buyers.length ? 2 : 1, color: C.gold, term: 'bloco0', title: t('{a} de {b} que compraram no lançamento já venderam', { a: b0.soldLater, b: b0.buyers.length }), fact: t('Quem compra no mesmo bloco da criação costuma ser o próprio criador ou robôs avisados antes.'), next: { label: t('Investigar o bloco 0'), wallets: b0.buyers, title: t('Quem comprou no bloco do lançamento') } })

  // Giro: só pontua quando passa muito do normal. Euforia espalhada por muita gente fica como informação.
  const tv = turnoverOf(r)
  if (kind === 'stable') {
    // stablecoin gira muito por natureza (é o dinheiro dos negócios): giro não é evidência
  } else if (tv && tv.ratio24 >= 1) {
    const red = tv.v.color === C.red
    const own = tv.vsOwn != null && tv.vsOwn >= 3 && tv.vsOwn <= 50 ? ' ' + t('É {k} a média dos dias anteriores.', { k: times(tv.vsOwn) }) : ''
    ev.push({ id: 'turnover', pts: kind ? 0 : red ? Math.max(1, tier(tv.ratio24, 10, 50, 200)) : 0, color: red ? C.red : '#B5651D', term: 'wash', title: t('Girou {k} o próprio valor em 24 h', { k: times(tv.ratio24) }), fact: tv.v.text + own })
  }

  // Fluxo recente: conta só quando o dinheiro é grande perto da pool.
  const f = trades.length >= 8 && kind !== 'stable' ? flowOf(trades, liq) : null
  const when = spanH ? t('nas últimas {h} h', { h: spanH }) : t('no período')
  const topSum = f ? f.topSell.reduce((s, x) => s + x.sell, 0) : 0
  const fewPts = f && f.concentrated && liq ? tier(topSum / liq, 0.05, 0.15, 0.4) : 0
  if (f && f.concentrated && fewPts)
    ev.push({ id: 'fewsell', pts: kind === 'wrapped' ? 0 : fewPts, color: C.red, title: t('{n} carteiras venderam {v} {w}', { n: f.topSell.length, v: usdShort(topSum), w: when }), fact: t('Foram {p}% de todas as vendas.', { p: f.pct(f.conc) }) + ofPool(topSum), rows: f.topSell.map((x) => ({ address: x.address, v: '−' + usdShort(x.sell), share: f.pct(x.sell / (f.sells || 1)) + '%' })), next: { label: t('Investigar quem mais vendeu'), wallets: f.topSell.map((x) => x.address), title: t('Quem mais vendeu') } })
  const out = f && f.net < 0 && liq ? -f.net / liq : 0
  if (out >= 0.05) ev.push({ id: 'outflow', pts: tier(out, 0.05, 0.15, 0.3), color: C.red, title: t('Saíram {v} a mais do que entraram', { v: usdShort(-f!.net) }), fact: t('{w}, vendas menos compras: {p}% da pool. Venda sem compra do outro lado derruba o preço.', { w: when.charAt(0).toUpperCase() + when.slice(1), p: f!.pct(out) }) })

  // Donos: as 10 maiores, separadas pelo tipo de conta (pool, cofre, corretora, criador, carteira comum)
  const top10 = h.reduce((s, x) => s + parseFloat(x.percentage || '0'), 0)
  // Só separa pessoas quando a rede confirmou o tipo de quase todas as 10 (sem resposta, uma conta de cofre pareceria pessoa).
  const known = h.length > 0 && h.filter((x) => kinds[x.address]).length >= Math.min(h.length, 8)
  const part = { pool: 0, locked: 0, exchange: 0, dev: 0, people: 0 }
  for (const x of h) {
    const p = parseFloat(x.percentage || '0')
    const k = kinds[x.address]?.kind
    if (x.address === dev) part.dev += p
    else if (k === 'pool' || k === 'curve') part.pool += p
    else if (k === 'lock' || k === 'stake' || k === 'vault' || k === 'multisig' || k === 'program') part.locked += p
    else if (k === 'exchange') part.exchange += p
    else part.people += p
  }
  const n1 = (v: number) => v.toLocaleString(loc(), { maximumFractionDigits: 1 }) + '%'
  if (top10 >= 50) {
    const bars = known
      ? [
          { label: t('pools'), p: part.pool, color: '#3C6E9F' },
          { label: t('cofres e bloqueios'), p: part.locked, color: C.purple },
          { label: t('corretoras'), p: part.exchange, color: C.gold },
          { label: t('criador'), p: part.dev, color: C.red },
          { label: t('carteiras comuns'), p: part.people, color: C.ink },
        ].filter((b) => b.p > 0.05)
      : undefined
    const holders = part.people + part.dev
    const next = { label: t('Investigar as 10 maiores'), wallets: h.map((x) => x.address), title: t('As 10 maiores carteiras') }
    if (known && holders < 25)
      ev.push({ id: 'top10', pts: 0, color: C.green, title: t('As 10 maiores são quase todas pools e cofres'), fact: t('As 10 maiores têm {p}, mas só {q} está com pessoas (carteiras comuns e criador). O resto não é de ninguém vender de uma vez.', { p: n1(top10), q: n1(holders) }), bars, next })
    else if (known) {
      // Tesouraria e time ficam em contas que a rede mostra como carteira comum. Se a concentração cabe na parte que
      // ainda não circula, é essa reserva (já contada em "Só X da oferta circula"): vira informação, sem ponto.
      const reserve = !kind && sup && sup.share < 0.6 && holders <= (1 - sup.share) * 100 + 10
      ev.push({ id: 'top10', pts: kind === 'wrapped' || reserve ? 0 : tier(holders, 25, 50, 75), color: C.gold, title: t('{q} do token está em 10 carteiras comuns', { q: n1(holders) }), fact: t('As 10 maiores têm {p}; tirando pools, cofres e corretoras, sobram {q} com carteiras comuns e o criador, que podem vender a qualquer hora.', { p: n1(top10), q: n1(holders) }) + (reserve ? ' ' + t('Como {c} da oferta ainda não circula, boa parte disso deve ser a reserva do projeto (time, tesouraria), que a rede mostra como carteira comum.', { c: pct(1 - sup!.share, 0) }) : ''), bars, next })
    }
    else
      ev.push({ id: 'top10', pts: kind === 'wrapped' ? 0 : top10 >= 80 ? 1 : 0, color: C.gold, title: t('As 10 maiores têm {p}', { p: n1(top10) }), fact: t('Pools incluídas: ainda não deu para separar quem é pool, cofre ou pessoa.'), bars, next })
  }

  // Quem está vendendo pra você: carteiras "de dentro" (maiores, bloco 0, primeiros compradores) vendendo
  // enquanto gente nova compra. É a saída de liquidez: o dinheiro de quem chega paga quem chegou antes.
  const exitEv = (() => {
    if (kind || trades.length < 8 || !liq) return null
    const NOT_PEOPLE = new Set(['pool', 'curve', 'lock', 'stake', 'vault', 'multisig', 'program', 'exchange'])
    const role = new Map<string, string>()
    for (const x of h) if (!NOT_PEOPLE.has(kinds[x.address]?.kind ?? '') && x.address !== dev) role.set(x.address, t('{n}ª maior', { n: x.rank }))
    for (const a of b0?.buyers ?? []) if (a !== dev && !role.has(a)) role.set(a, t('bloco 0'))
    const firstBuyers: string[] = []
    for (const x of [...(r.curveTrades ?? [])].sort((a, b) => a[0] - b[0]))
      if (x[2] === 'buy' && x[4] !== dev && !firstBuyers.includes(x[4])) {
        firstBuyers.push(x[4])
        if (firstBuyers.length >= 20) break
      }
    for (const a of firstBuyers) if (!role.has(a)) role.set(a, t('20 primeiros'))
    if (!role.size) return null
    const net = new Map<string, number>()
    let newBuy = 0
    const newBuyers = new Set<string>()
    for (const x of trades) {
      if (role.has(x[4])) net.set(x[4], (net.get(x[4]) ?? 0) + (x[2] === 'sell' ? x[3] : -x[3]))
      else if (x[2] === 'buy') {
        newBuy += x[3]
        newBuyers.add(x[4])
      }
    }
    const sellers = [...net].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
    const out = sellers.reduce((s, [, v]) => s + v, 0)
    if (out < 100 || out / liq < 0.01 || newBuy < out * 0.5) return null
    return {
      id: 'exit',
      pts: tier(out / liq, 0.02, 0.08, 0.25),
      color: C.red,
      title: t('Quem chegou antes vendeu {v} pra quem chegou agora', { v: usdShort(out) }),
      fact: t('{n} carteiras de dentro venderam {w}, enquanto {m} carteiras de fora compraram {b}.', { n: sellers.length, w: when, m: newBuyers.size, b: usdShort(newBuy) }) + ofPool(out),
      rows: sellers.slice(0, 5).map(([a, v]) => ({ address: a, v: '−' + usdShort(v), share: role.get(a) ?? '' })),
      next: { label: t('Investigar quem está saindo'), wallets: sellers.slice(0, 10).map(([a]) => a), title: t('Quem chegou antes e está vendendo') },
    } as Ev
  })()
  if (exitEv && exitEv.pts) ev.push(exitEv)

  // Alavancagem
  const lv = leverageOf(r)
  if (lv && lv.share != null && lv.level !== 'low') {
    const fact = t('{v} em apostas alavancadas abertas.', { v: usdShort(lv.oi) }) + (lv.sideLine ? ' ' + lv.sideLine : '')
    const title = t('Apostas alavancadas valem {p} do token', { p: pct(lv.share, lv.share < 0.1 ? 1 : 0) })
    if (lv.level === 'high') ev.push({ id: 'lev', pts: lv.share >= 0.5 ? 2 : 1, color: C.red, term: 'oi', title, fact: fact + ' ' + t('Uma queda pode virar efeito dominó de liquidações.') })
    else ev.push({ id: 'lev', pts: 0, color: C.gold, term: 'oi', title, fact })
  }

  // Preço
  const { ch } = lineOf(r, days)
  if (ch != null && ch <= -0.5) ev.push({ id: 'price', pts: ch <= -0.8 ? 2 : 1, color: C.red, title: t('O preço caiu {c} em {d} dias', { c: pct(Math.abs(ch), 0), d: days }), fact: ch <= -0.8 ? t('Quem comprou no começo do período perdeu mais de 80%.') : t('Quem comprou no começo do período perdeu mais da metade.') })

  // Pressão do período, pelas velas: quanto do volume foi em velas de queda. Cobre o período todo,
  // mesmo quando as negociações individuais só alcançam as últimas horas.
  const pr = pressureOf(r, days)
  if (pr && pr.down >= 0.62 && !kind)
    ev.push({ id: 'pressure', pts: tier(pr.down, 0.62, 0.72, 0.85), color: C.red, title: t('{p} do volume dos {d} dias foi em queda', { p: pct(pr.down, 0), d: days }), fact: t('Somando as velas {u} da maior pool: {a} negociados enquanto o preço caía, {b} enquanto subia.', { u: pr.hourly ? t('de 1 hora') : t('diárias'), a: usdShort(pr.downVol), b: usdShort(pr.upVol) }) })

  const score = ev.reduce((s, x) => s + x.pts, 0)
  // Uma evidência de peso 3 (honeypot, criador que saiu com muito, stablecoin fora da paridade…) basta para ALTA.
  const level = score >= 4 || ev.some((e) => e.pts >= 3) ? { text: t('ATENÇÃO ALTA'), color: C.red } : score >= 2 ? { text: t('ATENÇÃO MÉDIA'), color: C.gold } : { text: t('ATENÇÃO BAIXA'), color: C.green }
  ev.sort((a, b) => b.pts - a.pts)
  const vec = vectorOf(ev)
  const headline = headlineOf(level.text, vec)

  return (
    <View style={{ marginTop: S.m, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.ink, borderRadius: 10, padding: S.m }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingRight: S.xs }}>
          <Mono size={TS.label} color={C.ink} bold style={{ letterSpacing: 1 }}>{t('QUADRO DO CASO')}</Mono>
          <View style={{ alignSelf: 'flex-start', marginTop: 6 }}>
            <Stamp text={level.text} color={level.color} rotate={-3} />
          </View>
          <Text style={{ fontFamily: F.serif, fontSize: 21, lineHeight: 26, color: C.ink, marginTop: 8 }}>{headline}</Text>
          <Mono size={9.5} style={{ marginTop: 2 }}>{CALC} {score === 1 ? t('1 ponto · somado pelo Paper Trail') : t('{s} pontos · somados pelo Paper Trail', { s: score })}</Mono>
        </View>
        <Vector v={vec} color={level.color} />
      </View>

      <PeriodStrip r={r} days={days} trades={trades} spanH={spanH} />
      {ev.map((e, i) => (
        <View key={e.id} style={{ flexDirection: 'row', gap: S.s, marginTop: S.m, paddingTop: S.s, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed' }}>
          <View style={{ width: 26, alignItems: 'center' }}>
            <Text style={{ fontFamily: F.serif, fontSize: 18, color: e.color }}>{i + 1}</Text>
            {e.pts ? <Mono size={9.5} color={e.color} bold>+{e.pts}</Mono> : null}
            {e.pts ? (
              <View style={{ flexDirection: 'row', gap: 2, marginTop: 2 }} accessibilityLabel={e.pts === 1 ? t('peso 1 de 3') : t('peso {n} de 3', { n: e.pts })}>
                {[1, 2, 3].map((k) => <View key={k} style={{ width: 5, height: 5, borderRadius: 1, backgroundColor: k <= e.pts ? e.color : C.line }} />)}
              </View>
            ) : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 14.5, color: C.ink }}>{e.title}</Text>
            <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: 1 }}>
              <Text style={{ color: C.green }}>{FATO} </Text>
              {e.fact}
            </Text>
            {e.bars?.length ? (
              <View style={{ marginTop: 6 }}>
                <View style={{ flexDirection: 'row', height: 10, borderRadius: 3, overflow: 'hidden', backgroundColor: C.line }}>
                  {e.bars.map((b) => <View key={b.label} style={{ flex: b.p, backgroundColor: b.color }} />)}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.s, rowGap: 2, marginTop: 4 }}>
                  {e.bars.map((b) => (
                    <View key={b.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: b.color }} />
                      <Mono size={10}>{b.label} {b.p.toLocaleString(loc(), { maximumFractionDigits: 1 })}%</Mono>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            {e.rows?.length ? (
              <View style={{ marginTop: 6 }}>
                {e.rows.map((x, j) => (
                  <Tap key={x.address} onPress={() => onInvestigate?.([x.address], t('Quem mais vendeu'))} accessibilityRole="button"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: 5, borderBottomWidth: j < e.rows!.length - 1 ? 1 : 0, borderBottomColor: C.line, borderStyle: 'dashed' }}>
                    <Mono size={11} color={C.ink} bold style={{ width: 16 }}>{j + 1}º</Mono>
                    <Text style={{ flex: 1, fontFamily: F.monoBold, fontSize: 12.5, color: C.ink }}>{short(x.address)}</Text>
                    <Text style={{ fontFamily: F.monoBold, fontSize: 12.5, color: C.red }}>{x.v}</Text>
                    <Mono size={10.5} style={{ minWidth: 40, textAlign: 'right' }}>{x.share}</Mono>
                    <Text style={{ fontSize: 15, color: C.mute }}>›</Text>
                  </Tap>
                ))}
              </View>
            ) : null}
            {e.term ? <Explain term={e.term} /> : null}
            {e.next && onInvestigate ? <Link label={e.next.label} onPress={() => onInvestigate(e.next!.wallets, e.next!.title)} style={{ marginTop: 2 }} /> : null}
          </View>
        </View>
      ))}
      {!ev.length ? (
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: S.s }}>
          {t('O criador não vendeu, o giro está dentro do comum, as vendas recentes não vêm de poucas mãos e nenhuma carteira domina. Os detalhes estão abaixo.')}
        </Text>
      ) : null}
      <Tap onPress={() => setSharing(true)} accessibilityRole="button" accessibilityLabel={t('Compartilhar a trilha no X')}
        style={{ marginTop: S.m, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.s, paddingVertical: 11, borderRadius: 8, backgroundColor: C.ink }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.paper }}>𝕏</Text>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.paper }}>{t('Compartilhar a trilha no X')}</Text>
      </Tap>
      {sharing ? (
        <ShareCase
          visible
          onClose={() => setSharing(false)}
          card={{
            symbol: r.info?.symbol ?? short(token),
            name: r.info?.name ?? '',
            token,
            level,
            score,
            ev,
            stats: [
              ...(tv ? [{ k: t('GIRO 24 H ÷ VALOR'), v: times(tv.ratio24), color: tv.ratio24 >= 1 ? C.red : C.ink }] : []),
              ...(top10 ? [{ k: t('10 MAIORES TÊM'), v: `${top10.toLocaleString(loc(), { maximumFractionDigits: 1 })}%`, color: top10 >= 50 ? C.red : C.ink }] : []),
              ...(ch != null ? [{ k: t('PREÇO EM {d} DIAS', { d: days }), v: `${ch >= 0 ? '+' : '−'}${pct(Math.abs(ch), 0)}`, color: ch >= 0 ? C.green : C.red }] : []),
            ],
            post: postOf(r.info?.symbol ?? short(token), headline, ev, token),
          }}
        />
      ) : null}
      <Mono size={9.5} style={{ marginTop: S.m }}>{t('NÍVEL = SOMA DOS PONTOS (0–1 BAIXA · 2–3 MÉDIA · 4+ ALTA, OU UMA EVIDÊNCIA DE PESO 3). É UM ROTEIRO DE INVESTIGAÇÃO, NÃO UMA ACUSAÇÃO.')}</Mono>
    </View>
  )
}

/**
 * O post do X: o token, o nível, as evidências que couberem e de onde vêm os dados.
 * Cabe em 280 caracteres: corta evidências do fim (e, se precisar, encurta a primeira).
 */
function postOf(symbol: string, level: string, ev: Ev[], token: string) {
  ev = ev.filter((e) => e.pts > 0)
  const head = t('🔎 Trilha do papel de ${s}', { s: symbol.toUpperCase() }) + '\n' + level
  const url = tokenUrl(token)
  const foot = t('Dados: @coingecko_api · leitura: Paper Trail') + (url ? '\n' + url : '')
  const full = ev.map((e) => `• ${e.title}: ${e.fact.replace(/\.$/, '')}`)
  const short_ = ev.map((e) => `• ${e.title}`)
  const build = (ls: string[]) => [head, ls.join('\n'), foot].filter(Boolean).join('\n\n')
  const fits = (ls: string[]) => xLength(build(ls)) <= 280
  // Primeiro tenta todas só com o título; depois troca títulos por linhas completas enquanto couber.
  let ls = short_.slice(0, 5)
  while (ls.length > 1 && !fits(ls)) ls = ls.slice(0, -1)
  for (let i = 0; i < ls.length; i++) {
    const tryLs = [...ls]
    tryLs[i] = full[i]
    if (fits(tryLs)) ls = tryLs
  }
  if (ls.length && !fits(ls)) {
    const room = 280 - xLength(build([''])) - 1
    ls = [[...ls[0]].slice(0, Math.max(10, room)).join('') + '…']
  }
  return build(ls)
}

/**
 * O que aconteceu no período escolhido: preço, dinheiro negociado e quem dominou (compras × vendas).
 * Em tokens muito negociados, a CoinGecko só entrega as últimas horas de negociações: a faixa avisa isso,
 * para a pessoa saber que as pistas de venda olham essa janela e o resto vem das velas diárias.
 */
function PeriodStrip({ r, days, trades, spanH }: { r: TokenReport; days: number; trades: Trade[]; spanH?: number | null }) {
  const { line, ch } = lineOf(r, days)
  const vol = line.reduce((s, c) => s + (c[5] || 0), 0)
  const hi = line.length ? Math.max(...line.map((c) => c[2])) : 0
  const lo = line.length ? Math.min(...line.map((c) => c[3])) : 0
  const buy = trades.filter((x) => x[2] === 'buy').reduce((s, x) => s + x[3], 0)
  const sell = trades.filter((x) => x[2] === 'sell').reduce((s, x) => s + x[3], 0)
  const bs = buy + sell
  const pr = pressureOf(r, days)
  const cells = [
    ch != null ? { k: t('PREÇO'), v: `${ch >= 0 ? '+' : '−'}${pct(Math.abs(ch), Math.abs(ch) < 0.1 ? 1 : 0)}`, c: ch >= 0 ? C.green : C.red } : null,
    vol ? { k: t('VOLUME NA MAIOR POOL'), v: usdShort(vol), c: C.ink } : null,
    hi && lo ? { k: t('MÁX ÷ MÍN'), v: times(hi / lo), c: hi / lo >= 2 ? C.red : C.ink } : null,
  ].filter(Boolean) as { k: string; v: string; c: string }[]
  if (!cells.length && !bs) return null
  return (
    <View style={{ marginTop: S.m, paddingTop: S.s, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed' }}>
      <Mono size={10} color={C.ink} bold>{t('NOS ÚLTIMOS {d} DIAS', { d: days })}</Mono>
      <View style={{ flexDirection: 'row', marginTop: 4 }}>
        {cells.map((x) => (
          <View key={x.k} style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.monoBold, fontSize: 15, color: x.c }}>{x.v}</Text>
            <Mono size={9.5}>{x.k}</Mono>
          </View>
        ))}
      </View>
      {spanH && pr ? (
        <View style={{ marginTop: S.s }}>
          <View style={{ flexDirection: 'row', height: 8, borderRadius: 3, overflow: 'hidden', backgroundColor: C.line }}>
            <View style={{ flex: pr.upVol, backgroundColor: C.green }} />
            <View style={{ flex: pr.downVol, backgroundColor: C.red }} />
          </View>
          <Mono size={10} style={{ marginTop: 3 }}>{t('VOLUME DOS {d} DIAS: EM ALTA {a} · EM QUEDA {b}', { d: days, a: usdShort(pr.upVol), b: usdShort(pr.downVol) })}</Mono>
          {bs ? <Mono size={9.5}>{t('COMPRAS × VENDAS SÓ DA ÚLTIMA JANELA DE {h} H QUE A COINGECKO ENTREGA: {b} · {s}', { h: spanH, b: usdShort(buy), s: usdShort(sell) })}</Mono> : null}
        </View>
      ) : bs ? (
        <View style={{ marginTop: S.s }}>
          <View style={{ flexDirection: 'row', height: 8, borderRadius: 3, overflow: 'hidden', backgroundColor: C.line }}>
            <View style={{ flex: buy, backgroundColor: C.green }} />
            <View style={{ flex: sell, backgroundColor: C.red }} />
          </View>
          <Mono size={10} style={{ marginTop: 3 }}>
            {t('COMPRAS {b} · VENDAS {s}', { b: usdShort(buy), s: usdShort(sell) })}
            {spanH ? ' · ' + t('SÓ AS ÚLTIMAS {h} H DE NEGOCIAÇÕES: O TOKEN NEGOCIA DEMAIS PARA LER O PERÍODO TODO', { h: spanH }) : ''}
          </Mono>
        </View>
      ) : null}
    </View>
  )
}

/** Os seis eixos do vetor investigativo: cada evidência soma pontos no eixo de onde vem o risco. */
const AXES = ['dev', 'launch', 'conc', 'flow', 'market', 'contract'] as const
type Axis = (typeof AXES)[number]
const AXIS_OF: Record<string, Axis> = {
  devgrad: 'dev', devexit: 'dev', devsold: 'dev', devhold: 'dev',
  block0: 'launch', exit: 'launch',
  top10: 'conc', supply: 'conc',
  fewsell: 'flow', outflow: 'flow', pressure: 'flow',
  turnover: 'market', lev: 'market', price: 'market', peg: 'market', pegwobble: 'market',
  honeypot: 'contract', mint: 'contract', freeze: 'contract', issue: 'contract', nocap: 'contract', kind: 'contract',
}
const AXIS_LABEL = (): Record<Axis, string> => ({ dev: t('CRIADOR'), launch: t('LANÇAMENTO'), conc: t('CONCENTRAÇÃO'), flow: t('FLUXO'), market: t('MERCADO'), contract: t('CONTRATO') })
/** O que o eixo quer dizer, numa frase curta, para o título do quadro. */
const AXIS_SAYS = (): Record<Axis, string> => ({
  dev: t('o criador já tirou dinheiro'),
  launch: t('quem entrou primeiro está saindo'),
  conc: t('poucas carteiras mandam no token'),
  flow: t('tem mais gente vendendo do que comprando'),
  market: t('o mercado está distorcido'),
  contract: t('o contrato dá poder demais ao criador'),
})

export function vectorOf(ev: { id: string; pts: number }[]): Record<Axis, number> {
  const v = Object.fromEntries(AXES.map((a) => [a, 0])) as Record<Axis, number>
  for (const e of ev) {
    const a = AXIS_OF[e.id]
    if (a) v[a] = Math.min(3, v[a] + e.pts)
  }
  return v
}

function headlineOf(level: string, v: Record<Axis, number>) {
  const top = AXES.filter((a) => v[a] > 0).sort((a, b) => v[b] - v[a])
  if (!top.length) return t('Nada fora do comum neste período.')
  const say = AXIS_SAYS()
  const lead = level.charAt(0) + level.slice(1).toLocaleLowerCase()
  return top.length > 1 && v[top[1]] >= 2 ? t('{l}: {a} e {b}.', { l: lead, a: say[top[0]], b: say[top[1]] }) : t('{l}: {a}.', { l: lead, a: say[top[0]] })
}

/** Radar de seis eixos: de onde vem o risco. Cada anel é 1 ponto (máximo 3 por eixo). */
function Vector({ v, color }: { v: Record<Axis, number>; color: string }) {
  const W = 150
  const c = W / 2
  const R = 34
  const pt = (i: number, k: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / AXES.length
    return [c + Math.cos(a) * R * k, c + Math.sin(a) * R * k] as const
  }
  const ring = (k: number) => AXES.map((_, i) => pt(i, k).join(',')).join(' ')
  const shape = AXES.map((a, i) => pt(i, Math.max(0.08, v[a] / 3)).join(',')).join(' ')
  const L = AXIS_LABEL()
  const any = AXES.some((a) => v[a] > 0)
  return (
    <View accessibilityLabel={t('Vetor investigativo') + ': ' + AXES.map((a) => `${L[a]} ${v[a]}`).join(', ')} style={{ width: W, alignItems: 'center' }}>
      <Svg width={W} height={W}>
        {[1, 2, 3].map((k) => <Polygon key={k} points={ring(k / 3)} fill="none" stroke={C.line} strokeWidth={1} />)}
        {AXES.map((_, i) => {
          const [x, y] = pt(i, 1)
          return <Line key={i} x1={c} y1={c} x2={x} y2={y} stroke={C.line} strokeWidth={1} />
        })}
        {any ? <Polygon points={shape} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={2} /> : null}
        {AXES.map((a, i) => {
          if (!v[a]) return null
          const [x, y] = pt(i, v[a] / 3)
          return <Circle key={a} cx={x} cy={y} r={2.8} fill={color} />
        })}
        {AXES.map((a, i) => {
          const [x, y] = pt(i, 1.3)
          return (
            <SvgText key={a} x={x} y={y + 3} fontSize={7} fontWeight={v[a] ? '700' : '400'} fill={v[a] ? C.ink : C.mute} textAnchor="middle" fontFamily={F.mono}>
              {L[a]}
            </SvgText>
          )
        })}
      </Svg>
      <Mono size={8.5}>{t('VETOR INVESTIGATIVO')}</Mono>
    </View>
  )
}

/** Volume em velas de queda × de alta no período (velas de 1 h quando cobrem o período, senão diárias). */
function pressureOf(r: TokenReport, days: number) {
  const from = Date.now() / 1000 - days * 86400
  const h = r.hourly ?? []
  const hourly = h.length > 6 && h[0][0] <= from + 3600
  const line = hourly ? h.filter((x) => x[0] >= from) : (r.candles ?? []).slice(-days)
  if (line.length < 3) return null
  let upVol = 0
  let downVol = 0
  for (const x of line) (x[4] >= x[1] ? (upVol += x[5] || 0) : (downVol += x[5] || 0))
  const tot = upVol + downVol
  if (tot <= 0) return null
  return { down: downVol / tot, upVol, downVol, hourly }
}
