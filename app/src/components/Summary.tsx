/**
 * Quadro do caso: a investigação de um token numa página só. Cada sinal que o Paper Trail achou vira
 * uma evidência numerada, com os pontos que soma ao nível de atenção e o próximo passo para investigar.
 * O nível é a soma dos pontos, à vista: não é acusação nem recomendação.
 */
import { useState } from 'react'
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

type Ev = { pts: number; color: string; title: string; fact: string; term?: Term; rows?: { address: string; v: string; share: string }[]; bars?: { label: string; p: number; color: string }[]; next?: { label: string; wallets: string[]; title: string } }

export function Summary({ r, days, trades, spanH, token, onInvestigate }: { r: TokenReport; days: number; trades: Trade[]; spanH?: number | null; token: string; onInvestigate?: (wallets: string[], title: string) => void }) {
  const ev: Ev[] = []
  const [sharing, setSharing] = useState(false)
  const h = (r.holders ?? []).slice(0, 10)
  const kinds = useKinds(h.map((x) => x.address), Object.fromEntries(h.map((x) => [x.address, x.label])))
  const dev = r.info?.developer_address ?? null

  // Criador
  const moves = devMoves(r.devTrades ?? [], token)
  const dsell = devSellAfterGraduation(moves, r.info?.launchpad_details?.completed_at ?? undefined)
  const devSold = moves.filter((m) => m.kind === 'sell').reduce((s, m) => s + m.usd, 0)
  const devBought = moves.filter((m) => m.kind === 'buy').reduce((s, m) => s + m.usd, 0)
  if (dev && dsell && dsell.seconds < 3600)
    ev.push({ pts: 2, color: C.red, term: 'graduar', title: t('O criador vendeu logo depois de graduar'), fact: t('{n} depois da graduação, vendeu {v}.', { n: dsell.seconds < 120 ? t('{n} s', { n: dsell.seconds }) : t('{n} min', { n: Math.round(dsell.seconds / 60) }), v: usdShort(dsell.usd) }), next: { label: t('Investigar o criador'), wallets: [dev], title: t('O criador do token') } })
  else if (dev && devSold >= 1000 && devSold >= devBought * 3) {
    const firstBuy = moves.find((m) => m.kind === 'buy')
    const firstSell = moves.find((m) => m.kind === 'sell')
    const mins = firstBuy && firstSell ? Math.max(0, Math.round((Date.parse(firstSell.ts) - Date.parse(firstBuy.ts)) / 60000)) : null
    ev.push({ pts: 2, color: C.red, title: t('O criador saiu com muito mais do que pôs'), fact: t('Comprou {a} e vendeu {b}.', { a: usdShort(devBought), b: usdShort(devSold) }) + (mins != null && mins <= 120 ? ' ' + (mins < 1 ? t('A primeira venda veio em menos de 1 minuto.') : t('A primeira venda veio {n} min depois da primeira compra.', { n: mins })) : ''), next: { label: t('Investigar o criador'), wallets: [dev], title: t('O criador do token') } })
  } else if (dev && devSold > 0)
    ev.push({ pts: devSold >= 100 ? 1 : 0, color: C.gold, title: t('O criador vendeu parte'), fact: t('Vendas do criador vistas: {v}.', { v: usdShort(devSold) }), next: { label: t('Investigar o criador'), wallets: [dev], title: t('O criador do token') } })
  const dh = parseFloat(r.info?.developer_holding_percentage ?? '')
  if (dev && dh >= 5) ev.push({ pts: 1, color: C.gold, title: t('O criador ainda tem muito'), fact: t('{p}% do total está com o criador: se ele vender, o preço sente.', { p: dh.toLocaleString(loc(), { maximumFractionDigits: 1 }) }), next: { label: t('Investigar o criador'), wallets: [dev], title: t('O criador do token') } })

  // Poderes do criador e oferta (tokenomics da CoinGecko)
  if (power(r.info?.is_honeypot) === 'yes') ev.push({ pts: 3, color: C.red, term: 'honeypot', title: t('Marcado como honeypot'), fact: t('A CoinGecko indica que quem compra não consegue vender.') })
  const kind = kindOf(r)
  const peg = pegOf(r)
  if (peg && Math.abs(peg.off) >= 0.01)
    ev.push({ pts: 3, color: C.red, title: t('Stablecoin fora da paridade'), fact: t('Vale {p} em vez de US$ 1: o mercado duvida que dê para resgatar 1 por 1.', { p: '$' + peg.price.toFixed(3) }) })
  else if (peg && Math.abs(peg.off) >= 0.003)
    ev.push({ pts: 0, color: C.gold, title: t('Paridade balançando'), fact: t('Vale {p} em vez de US$ 1.', { p: '$' + peg.price.toFixed(4) }) })
  if (kind) {
    // Emissor ou protocolo: criar e queimar é o funcionamento. O congelamento da stablecoin vira aviso, não ponto.
    const note = kindNote(r)
    if (note) ev.push({ pts: 0, color: C.gold, term: power(r.info?.freeze_authority) === 'yes' ? 'freeze' : 'mint', title: kind === 'stable' ? (power(r.info?.freeze_authority) === 'yes' ? t('O emissor pode congelar carteiras') : t('Stablecoin com emissor')) : kind === 'staked' ? t('Token de staking') : t('Token embrulhado'), fact: note })
  }
  if (!kind && power(r.info?.mint_authority) === 'yes') ev.push({ pts: 2, color: C.red, term: 'mint', title: t('O criador pode fabricar mais tokens'), fact: t('A autoridade de criação (mint) não foi renunciada: a oferta pode crescer a qualquer momento.') })
  if (!kind && power(r.info?.freeze_authority) === 'yes') ev.push({ pts: 2, color: C.red, term: 'freeze', title: t('Carteiras podem ser congeladas'), fact: t('A autoridade de congelamento (freeze) está ativa: o token pode ser travado na carteira de quem tem.') })
  const sup = supplyOf(r)
  const is = issuanceLines(r)
  if (!kind && sup && sup.share < 0.5)
    ev.push({
      pts: 1,
      color: C.gold,
      term: 'fdv',
      title: t('A maior parte ainda não circula'),
      fact:
        t('Só {p} da oferta circula.', { p: pct(sup.share, 0) }) +
        ' ' + is.capLine +
        (is.rateLine ? ' ' + is.rateLine + (is.flat ? ' ' + t('O resto está travado e pode ser liberado depois.') : '') : ' ' + t('O resto pode entrar no mercado depois.')),
    })
  if (kind) {
    // oferta segue depósitos e resgates: sem evidência de emissão
  } else if (is.rate30 != null && is.rate30 >= 0.05)
    ev.push({ pts: 1, color: C.red, title: t('Emissão acelerada'), fact: is.rateLine ?? '' })
  else if (is.cap === 'infinite' && !(sup && sup.share < 0.5)) ev.push({ pts: 0, color: C.gold, title: t('Emissão sem teto'), fact: is.capLine + (is.rateLine ? ' ' + is.rateLine : '') })

  // Bloco 0
  const b0 = block0(r.curveTrades ?? [], dev)
  if (b0 && b0.buyers.length >= 3 && b0.soldLater >= b0.buyers.length / 2)
    ev.push({ pts: 1, color: C.gold, term: 'bloco0', title: t('Quem entrou no lançamento já saiu'), fact: t('{a} de {b} carteiras que compraram no primeiro bloco já venderam.', { a: b0.soldLater, b: b0.buyers.length }), next: { label: t('Investigar o bloco 0'), wallets: b0.buyers, title: t('Quem comprou no bloco do lançamento') } })

  // Giro
  const tv = turnoverOf(r)
  if (kind === 'stable') {
    // stablecoin gira muito por natureza (é o dinheiro dos negócios): giro não é evidência
  } else if (tv && tv.v.color === C.red) ev.push({ pts: 2, color: C.red, term: 'wash', title: tv.v.title, fact: `${times(tv.ratio24)} ${t('o valor do token em 24 h')}` })
  else if (tv && tv.v.color === '#B5651D' && !kind) ev.push({ pts: 1, color: '#B5651D', title: tv.v.title, fact: `${times(tv.ratio24)} ${t('o valor do token em 24 h')}` })

  // Fluxo recente
  const liq = (r.pools ?? []).reduce((s, p) => s + p.reserveUsd, 0)
  const f = trades.length >= 8 && kind !== 'stable' ? flowOf(trades, liq) : null
  const when = spanH ? t('nas últimas {h} h', { h: spanH }) : t('no período')
  if (f && f.concentrated)
    ev.push({ pts: 1, color: C.red, title: t('Poucas mãos vendendo'), fact: t('{p}% das vendas {w} vieram de {n} carteiras.', { p: f.pct(f.conc), w: when, n: f.topSell.length }), rows: f.topSell.map((x) => ({ address: x.address, v: '−' + usdShort(x.sell), share: f.pct(x.sell / (f.sells || 1)) + '%' })), next: { label: t('Investigar quem mais vendeu'), wallets: f.topSell.map((x) => x.address), title: t('Quem mais vendeu') } })
  if (f && f.net < 0 && liq && -f.net / liq >= 0.05) ev.push({ pts: 1, color: C.red, title: t('Pressão de venda'), fact: t('Saiu {v} a mais do que entrou {w}: {p}% da pool.', { v: usdShort(-f.net), w: when, p: f.pct(-f.net / liq) }) })

  // Donos: as 10 maiores, separadas pelo tipo de conta (pool, cofre, corretora, criador, carteira comum)
  const top10 = h.reduce((s, x) => s + parseFloat(x.percentage || '0'), 0)
  const known = h.some((x) => kinds[x.address])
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
      ev.push({ pts: 0, color: C.green, title: t('As 10 maiores são quase todas pools e cofres'), fact: t('As 10 maiores têm {p}, mas só {q} está com pessoas (carteiras comuns e criador). O resto não é de ninguém vender de uma vez.', { p: n1(top10), q: n1(holders) }), bars, next })
    else
      ev.push({ pts: 1, color: C.gold, title: t('Poucas carteiras têm muito'), fact: known ? t('As 10 maiores têm {p}; {q} disso está com pessoas (carteiras comuns e criador), que podem vender a qualquer hora.', { p: n1(top10), q: n1(holders) }) : t('As 10 maiores têm {p}% (pools incluídas).', { p: top10.toLocaleString(loc(), { maximumFractionDigits: 1 }) }), bars, next })
  }

  // Alavancagem
  const lv = leverageOf(r)
  if (lv && lv.share != null && lv.level !== 'low') {
    const fact = t('{v} em apostas alavancadas abertas, {p} do valor do token.', { v: usdShort(lv.oi), p: pct(lv.share, lv.share < 0.1 ? 1 : 0) }) + (lv.sideLine ? ' ' + lv.sideLine : '')
    if (lv.level === 'high') ev.push({ pts: 1, color: C.red, term: 'oi', title: t('Muita alavancagem'), fact: fact + ' ' + t('Uma queda pode virar efeito dominó de liquidações.') })
    else ev.push({ pts: 0, color: C.gold, term: 'oi', title: t('Há apostas alavancadas'), fact })
  }

  // Preço
  const { ch } = lineOf(r, days)
  if (ch != null && ch <= -0.5) ev.push({ pts: 1, color: C.red, title: t('Preço desabou'), fact: t('{c} em {d} dias.', { c: '−' + pct(Math.abs(ch), 0), d: days }) })

  // Token embrulhado: quem guarda o lastro e os arbitradores concentram saldo e vendas por natureza. Fica como informação, sem ponto.
  if (kind === 'wrapped') for (const e of ev) if (e.title === t('Poucas carteiras têm muito') || e.title === t('Poucas mãos vendendo')) e.pts = 0
  const score = ev.reduce((s, x) => s + x.pts, 0)
  const level = score >= 4 ? { text: t('ATENÇÃO ALTA'), color: C.red } : score >= 2 ? { text: t('ATENÇÃO MÉDIA'), color: C.gold } : { text: t('ATENÇÃO BAIXA'), color: C.green }
  ev.sort((a, b) => b.pts - a.pts)
  const nEv = ev.filter((e) => e.pts > 0).length

  return (
    <View style={{ marginTop: S.m, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.ink, borderRadius: 10, padding: S.m }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Mono size={TS.label} color={C.ink} bold style={{ letterSpacing: 1 }}>{t('QUADRO DO CASO')}</Mono>
          <Mono size={TS.label} style={{ letterSpacing: 0 }}>{short(token)}</Mono>
          <Text style={{ fontFamily: F.serif, fontSize: 22, color: C.ink, marginTop: 2 }}>
            {nEv ? (nEv === 1 ? t('1 evidência') : t('{n} evidências', { n: nEv })) : t('Nada fora do comum')}
          </Text>
          <Mono size={9.5}>{CALC} {score === 1 ? t('1 ponto · somado pelo Paper Trail') : t('{s} pontos · somados pelo Paper Trail', { s: score })}</Mono>
        </View>
        <Stamp text={level.text} color={level.color} rotate={-4} />
      </View>

      {ev.map((e, i) => (
        <View key={e.title} style={{ flexDirection: 'row', gap: S.s, marginTop: S.m, paddingTop: S.s, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed' }}>
          <View style={{ width: 26, alignItems: 'center' }}>
            <Text style={{ fontFamily: F.serif, fontSize: 18, color: e.color }}>{i + 1}</Text>
            {e.pts ? <Mono size={9.5} color={e.color} bold>+{e.pts}</Mono> : null}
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
                    <Mono size={10.5} style={{ width: 40, textAlign: 'right' }}>{x.share}</Mono>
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
            post: postOf(r.info?.symbol ?? short(token), level.text, ev, token),
          }}
        />
      ) : null}
      <Mono size={9.5} style={{ marginTop: S.m }}>{t('NÍVEL = SOMA DOS PONTOS (0–1 BAIXA · 2–3 MÉDIA · 4+ ALTA). É UM ROTEIRO DE INVESTIGAÇÃO, NÃO UMA ACUSAÇÃO.')}</Mono>
    </View>
  )
}

/**
 * O post do X: o token, o nível, as evidências que couberem e de onde vêm os dados.
 * Cabe em 280 caracteres: corta evidências do fim (e, se precisar, encurta a primeira).
 */
function postOf(symbol: string, level: string, ev: Ev[], token: string) {
  ev = ev.filter((e) => e.pts > 0)
  const head = t('🔎 Trilha do papel de ${s}', { s: symbol.toUpperCase() }) + '\n' + `${level} · ${ev.length ? (ev.length === 1 ? t('1 evidência') : t('{n} evidências', { n: ev.length })) : t('Nada fora do comum')}`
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
