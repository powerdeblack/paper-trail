/**
 * Quem comprou e quem vendeu, com leitura: o saldo (compras − vendas) comparado ao dinheiro na pool,
 * se as vendas estão concentradas em poucas carteiras, e quem mais vendeu e comprou (toque para investigar).
 */
import { Text, View } from 'react-native'
import { short, usdShort } from '../lib/analysis'
import { loc, t, tp } from '../lib/i18n'
import type { Trade } from '../lib/types'
import { C, F, S, TS } from '../theme'
import { Body, CALC, Chevron, FATO, Link, Mono, SectionHead, Tap, Fine } from './ui'
import { MyLabel } from './WalletTags'

type W = { address: string; buy: number; sell: number; net: number }

type Reading = { color: string; title: string; text: string }

/** Contas e leitura do fluxo (compartilhado com o resumo do topo). */
export function flowOf(trades: Trade[], liquidity: number) {
  const by = new Map<string, W>()
  for (const [, , kind, v, w] of trades) {
    const x = by.get(w) ?? { address: w, buy: 0, sell: 0, net: 0 }
    if (kind === 'buy') x.buy += v
    else x.sell += v
    x.net = x.buy - x.sell
    by.set(w, x)
  }
  const all = [...by.values()]
  const buys = all.reduce((s, x) => s + x.buy, 0)
  const sells = all.reduce((s, x) => s + x.sell, 0)
  const buyers = all.filter((x) => x.buy > 0).length
  const sellers = all.filter((x) => x.sell > 0).length
  const net = buys - sells
  const netPct = liquidity ? Math.abs(net) / liquidity : 0
  // Concentração pelo saldo (vendeu − comprou), a mesma régua da lista "mais venderam": robô que compra e vende muito não conta como quem sai.
  const outs = all.filter((x) => x.net < 0).sort((a, b) => a.net - b.net)
  const outTotal = outs.reduce((s, x) => s - x.net, 0)
  const topSell = outs.slice(0, 5)
  const conc = outTotal ? topSell.reduce((s, x) => s - x.net, 0) / outTotal : 0
  const netSellers = all.filter((x) => x.net < 0).sort((a, b) => a.net - b.net).slice(0, 3)
  const netBuyers = all.filter((x) => x.net > 0).sort((a, b) => b.net - a.net).slice(0, 3)
  const pct = (x: number) => (x * 100).toLocaleString(loc(), { maximumFractionDigits: x < 0.1 ? 1 : 0 })
  // Equilíbrio: os dois lados existem e o saldo é pequeno perto do total negociado.
  const balanced = buys > 0 && sells > 0 && Math.abs(net) < (buys + sells) * 0.1
  const few = trades.length < 8
  const pressure: Reading = few
    ? { color: C.mute, title: t('Poucos negócios lidos'), text: t('Só {n} negócios no período lido: pouco para tirar conclusão sobre quem está empurrando o preço.', { n: trades.length }) }
    : balanced
      ? { color: C.ink, title: t('Equilíbrio'), text: t('Compras e vendas quase se anulam no período. Ninguém está empurrando o preço com força.') }
      : net < 0
        ? { color: C.red, title: t('Pressão de venda'), text: liquidity ? t('Saiu {v} a mais do que entrou: {p}% do dinheiro que está hoje na pool ({l}). Venda sem compra do outro lado derruba o preço.', { v: usdShort(-net), p: pct(netPct), l: usdShort(liquidity) }) : t('Saiu {v} a mais do que entrou.', { v: usdShort(-net) }) }
        : { color: C.green, title: t('Pressão de compra'), text: liquidity ? t('Entrou {v} a mais do que saiu: {p}% do dinheiro que está hoje na pool ({l}). Compra sem venda do outro lado sobe o preço.', { v: usdShort(net), p: pct(netPct), l: usdShort(liquidity) }) : t('Entrou {v} a mais do que saiu.', { v: usdShort(net) }) }
  const concentrated = !few && topSell.length >= 2 && conc >= 0.5
  return { buys, sells, buyers, sellers, net, pressure, topSell, conc, concentrated, netSellers, netBuyers, pct }
}

export function FlowReading({ trades, liquidity, scope, spanH, onInvestigate }: { trades: Trade[]; liquidity: number; scope: string; spanH?: number | null; onInvestigate: (wallets: string[], title: string) => void }) {
  const { buys, sells, buyers, sellers, net, pressure, topSell, conc, concentrated, netSellers, netBuyers, pct } = flowOf(trades, liquidity)
  if (!buys && !sells) return <Body style={{ marginTop: S.s }}>{t('Sem negociações no período para desenhar o fluxo.')}</Body>
  return (
    <>
      <SectionHead title={t('QUEM COMPROU E QUEM VENDEU')} right={spanH ? t('ÚLTIMAS {h} H', { h: spanH }) : undefined} />
      {spanH ? (
        <Body size={12.5} color={C.mute} style={{ marginBottom: S.s }}>
          {t('A CoinGecko entrega os negócios um a um só das últimas {h} h deste token. Os botões de dias acima não mudam esta parte.', { h: spanH })}
        </Body>
      ) : null}
      <View style={{ flexDirection: 'row', gap: S.m }}>
        <View style={{ flex: 1 }}>
          <Mono size={TS.label}>{t('COMPRAS')}</Mono>
          <Text style={{ fontFamily: F.serif, fontSize: 22, color: C.green }} numberOfLines={1} adjustsFontSizeToFit>{usdShort(buys)}</Text>
          <Mono size={TS.label}>{tp(buyers, '{n} carteira', '{n} carteiras')}</Mono>
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Mono size={TS.label}>{t('VENDAS')}</Mono>
          <Text style={{ fontFamily: F.serif, fontSize: 22, color: C.red }} numberOfLines={1} adjustsFontSizeToFit>{usdShort(sells)}</Text>
          <Mono size={TS.label}>{tp(sellers, '{n} carteira', '{n} carteiras')}</Mono>
        </View>
      </View>

      <View style={{ marginTop: S.m, borderLeftWidth: 3, borderLeftColor: pressure.color, paddingLeft: S.s }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: pressure.color }}>{pressure.title} · {t('saldo')} {net < 0 ? '−' : '+'}{usdShort(Math.abs(net))}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: 2 }}>{pressure.text}</Text>
      </View>
      {topSell.length >= 2 && trades.length >= 8 ? (
        <View style={{ marginTop: S.s, borderLeftWidth: 3, borderLeftColor: concentrated ? C.red : C.line, paddingLeft: S.s }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: concentrated ? C.red : C.ink }}>{concentrated ? t('Venda concentrada') : t('Venda espalhada')}</Text>
          <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: 2 }}>
            {t('Descontando o que cada uma comprou, as {n} carteiras que mais venderam fizeram {p}% da venda.', { n: topSell.length, p: pct(conc) })}{' '}
            {concentrated ? t('Poucas mãos estão saindo: vale ver quem são.') : t('É muita gente vendendo um pouco, não uma baleia saindo.')}
          </Text>
          {concentrated ? <Link label={t('Investigar quem mais vendeu')} onPress={() => onInvestigate(topSell.map((x) => x.address), t('Quem mais vendeu'))} style={{ marginTop: 4 }} /> : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: S.m, marginTop: S.m }}>
        <Side title={t('MAIS VENDERAM')} rows={netSellers} color={C.red} onPick={(w) => onInvestigate([w], t('Uma das que mais venderam'))} />
        <Side title={t('MAIS COMPRARAM')} rows={netBuyers} color={C.green} onPick={(w) => onInvestigate([w], t('Uma das que mais compraram'))} />
      </View>
      <Fine>
        {spanH ? '' : scope + '\n'}
        {t('NEGÓCIOS: COINGECKO')} · {t('SALDO, CONCENTRAÇÃO E LEITURA: PAPER TRAIL')}
      </Fine>
    </>
  )
}

function Side({ title, rows, color, onPick }: { title: string; rows: W[]; color: string; onPick: (w: string) => void }) {
  return (
    <View style={{ flex: 1 }}>
      <Mono size={TS.label} color={C.ink} bold>{title}</Mono>
      {rows.length ? (
        rows.map((x) => (
          <Tap key={x.address} onPress={() => onPick(x.address)} accessibilityRole="button" accessibilityLabel={t('Investigar a carteira {a}', { a: short(x.address) })}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink }}>{short(x.address)}</Text>
              <MyLabel address={x.address} />
              <Mono size={11} color={color} bold>{x.net < 0 ? '−' : '+'}{usdShort(Math.abs(x.net))}</Mono>
            </View>
            <Chevron />
          </Tap>
        ))
      ) : (
        <Body size={12} color={C.mute}>—</Body>
      )}
    </View>
  )
}
