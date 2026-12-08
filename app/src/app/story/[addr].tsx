import { useLocalSearchParams, useRouter } from 'expo-router'
import { Cover } from '../../components/Cover'
import { Loading } from '../../components/Loading'
import { useMemo, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Tap as Pressable } from '../../components/ui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Body, Foot, Mono, CALC, FATO, Legend } from '../../components/ui'
import { amountShort, clock, operation, price, qty, short, signedUsd, usdShort, when, type Operation } from '../../lib/analysis'
import { NETWORK_NAME, loadWallet, networkOf, useAsync } from '../../lib/data'
import { C, F, S, TS } from '../../theme'
import { t, tp } from '../../lib/i18n'
import { safeOpen, walletUrl } from '../../lib/links'

const num = (x: any) => parseFloat(x ?? '0') || 0
const n = num

export default function Story() {
  const { addr } = useLocalSearchParams<{ addr: string }>()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const w = useAsync(() => loadWallet(addr), [addr])
  const net = networkOf(addr)

  const ops = useMemo<Operation[]>(() => {
    const st = w.data?.pnl?.token_stats ?? []
    return [...st]
      .filter((s) => num(s.total_buy_usd) + num(s.total_sell_usd) > 0.01)
      .sort((a, b) => num(b.total_buy_usd) + num(b.total_sell_usd) - num(a.total_buy_usd) - num(a.total_sell_usd))
      .slice(0, 8)
      .map((s) => {
        const known = (w.data?.balances?.length ?? 0) > 0
        const b = w.data?.balances?.find((x) => x.address === s.address)
        return operation(s, w.data?.trades ?? [], known ? (b ? { amount: n(b.balance), usd: n(b.value_usd) } : null) : undefined)
      })
  }, [w.data])
  const [sel, setSel] = useState(0)
  const op = ops[Math.min(sel, ops.length - 1)]

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + S.xs, paddingHorizontal: S.xl - 4, paddingBottom: S.xxl }}>
        <Pressable onPress={() => router.back()} accessibilityLabel={t("Voltar")} style={{ height: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>‹ {t('Voltar')}</Text>
        </Pressable>
        <Cover name="historia" />
        <Mono size={TS.label}>{t('SIGA O DINHEIRO')} · {NETWORK_NAME[net].toUpperCase()} · {short(addr)}</Mono>
        <Text style={{ fontFamily: F.serif, fontSize: TS.h1, color: C.ink, letterSpacing: -0.6, marginTop: S.xs }}>{t("Operações")}</Text>
        <Body style={{ marginTop: S.xs }}>{t("Escolha um token e veja quando o dinheiro entrou, quando saiu e onde está agora.")}</Body>

        {w.loading ? <Loading style={{ marginTop: 40 }} /> : null}
        {w.error ? <Body color={C.red} style={{ marginTop: S.l }}>{w.error}</Body> : null}
        {!w.loading && !op ? <Body style={{ marginTop: S.xl }}>{t("Esta carteira ainda não tem compras e vendas para mostrar.")}</Body> : null}

        {ops.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: S.l, marginHorizontal: -(S.xl - 4) }} contentContainerStyle={{ paddingHorizontal: S.xl - 4, gap: S.s }}>
            {ops.map((o, i) => {
              const on = o === op
              const res = o.realized + (o.verified ? o.unrealized ?? 0 : 0)
              return (
                <Pressable key={o.address} onPress={() => setSel(i)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                  style={{ paddingHorizontal: S.m, paddingVertical: S.s, borderRadius: 12, borderWidth: 1.5, borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent' }}>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: on ? C.paper : C.ink }}>{o.symbol}</Text>
                  <Text style={{ fontFamily: F.monoBold, fontSize: 11, color: on ? C.paper : res >= 0 ? C.green : C.red }}>{signedUsd(res)}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
        ) : null}

        {op ? <OpView op={op} wallet={addr} net={net} /> : null}
        <Foot>{t("DADOS: COINGECKO · DATAS EXATAS SÓ DOS ÚLTIMOS 7 DIAS · RESULTADO POR VENDA É ESTIMADO PELO PREÇO MÉDIO DE COMPRA")}</Foot>
      </ScrollView>
    </View>
  )
}


function OpView({ op, wallet, net }: { op: Operation; wallet: string; net: string }) {
  const result = op.realized + (op.verified ? op.unrealized ?? 0 : 0)
  const stuck = op.verified && op.held > 0 && op.unrealized != null && op.unrealized < -0.005
  const dated = op.events.slice(-10)
  const hidden = op.events.length - dated.length
  return (
    <View style={{ marginTop: S.xl }}>
      {/* Resumo: três números, mesma régua */}
      <View style={{ flexDirection: 'row', borderTopWidth: 2, borderBottomWidth: 2, borderColor: C.ink }}>
        <Cell label={`${FATO} ${t('COLOCOU · US$')}`} value={amountShort(op.buyUsd)} />
        <Cell label={`${FATO} ${t('TIROU · US$')}`} value={amountShort(op.sellUsd)} border />
        <Cell label={op.verified ? `${CALC} ${t('RESULTADO · US$')}` : `${FATO} ${t('LUCRO NAS VENDAS')}`} value={(result < 0 ? '−' : '+') + amountShort(result)} color={result >= 0 ? C.green : C.red} border />
      </View>
      <Legend />

      {/* Roteiro */}
      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.xl, letterSpacing: 1.2 }}>{t("ROTEIRO")}</Mono>
      <View style={{ marginTop: S.m }}>
        {op.undatedBuys + op.undatedSells > 0 ? (
          <Node
            date={dated.length ? t('ANTES DE {d}', { d: when(dated[0].at).toUpperCase() }) : t('SEM DATA NA FONTE')}
            title={tp(op.undatedBuys, '{n} compra', '{n} compras') + ' · ' + tp(op.undatedSells, '{n} venda', '{n} vendas')}
            body={t('Preço médio de compra {p}', { p: price(op.avgBuy) }) + (op.sells ? ' · ' + t('de venda {p}', { p: price(op.avgSell) }) : '') + '.'}
            dot={C.mute}
          />
        ) : null}
        {hidden > 0 ? <Node date="" title={t('+{n} grupos de negociações mais antigos nesta semana', { n: hidden })} dot={C.line} /> : null}
        {dated.map((e, i) => (
          <Node
            key={i}
            date={(e.end ? `${when(e.at)} → ${clock(e.end)}` : when(e.at)).toUpperCase()}
            tag={(e.kind === 'buy' ? t('COMPRA') : t('VENDA')) + (e.count ? ` ×${e.count}` : '')}
            tagColor={e.kind === 'buy' ? C.ink : C.gold}
            title={t(e.kind === 'buy' ? 'Comprou {q} {s} por {v}' : 'Vendeu {q} {s} por {v}', { q: qty(e.amount), s: op.symbol, v: usdShort(e.usd) })}
            body={t(e.count ? 'preço médio {p}' : 'a {p}', { p: price(e.price) })}
            right={e.realized != null && Math.abs(e.realized) >= 0.01 ? signedUsd(e.realized) : undefined}
            rightColor={(e.realized ?? 0) >= 0 ? C.green : C.red}
            rightLabel={`${CALC} ${t('REALIZOU')}`}
            dot={e.kind === 'buy' ? C.ink : C.gold}
          />
        ))}
        <Node
          last
          date={t('AGORA')}
          title={
            op.held > 0 && op.heldCost >= 0.01
              ? op.verified
                ? t('{q} {s} nesta carteira', { q: qty(op.held), s: op.symbol })
                : t('Saldo de {s} não informado', { s: op.symbol })
              : op.movedOut > 0
                ? t('{q} {s} saíram sem venda', { q: qty(op.movedOut), s: op.symbol })
                : t('Saiu de tudo')
          }
          body={
            op.held > 0 && op.heldCost >= 0.01
              ? op.verified
                ? t('Custaram {a}. Hoje valem {b}.', { a: usdShort(op.heldCost), b: usdShort(op.heldNow ?? 0) }) + (op.movedOut > 0 ? ' ' + t('Outros {q} saíram por transferência.', { q: qty(op.movedOut) }) : '')
                : t('A CoinGecko não informa saldos da {r}. Para ver o que ainda está na carteira, abra o explorador.', { r: NETWORK_NAME[net] })
              : op.movedOut > 0
                ? t('Saíram por transferência, marketplace ou ponte, não por venda. Toque em “ver transferências” abaixo para achar o destino.')
                : t('Lucro ou perda já foi realizado nas vendas: {v}.', { v: signedUsd(op.realized) })
          }
          dot={stuck ? C.red : op.verified ? C.green : C.gold}
        />
      </View>

      {op.movedOut > 0 ? (
        <Pressable onPress={() => safeOpen(walletUrl(net, wallet, op.address))} style={{ marginTop: S.s, marginLeft: 28 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t('Ver transferências de {s}', { s: op.symbol })} ›</Text>
        </Pressable>
      ) : null}
      {stuck ? (
        <View style={{ marginTop: S.l, borderLeftWidth: 4, borderLeftColor: C.red, backgroundColor: C.card, padding: S.m }}>
          <Mono size={TS.label} color={C.red} bold style={{ letterSpacing: 1 }}>{t("ONDE ESTÁ PRESO")}</Mono>
          <Text style={{ fontFamily: F.serifSemi, fontSize: TS.h2, color: C.ink, marginTop: S.xs }}>
            {t('{v} em {s}', { v: usdShort(-(op.unrealized ?? 0)), s: op.symbol })}
          </Text>
          <Body size={TS.small} style={{ marginTop: S.xs }}>
            {t('Você segura {q} {s} (conferido no saldo). Para esse dinheiro voltar, o preço precisa subir de {a} para {b}, o seu preço médio de compra.', { q: qty(op.held), s: op.symbol, a: price(op.heldNow && op.held ? op.heldNow / op.held : 0), b: price(op.avgBuy) })}
          </Body>
        </View>
      ) : null}
      {!op.verified ? (
        <Pressable onPress={() => safeOpen(walletUrl(net, wallet, op.address))} style={{ marginTop: S.s, marginLeft: 28 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t("Ver saldo e transferências no explorador")} ›</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

function Cell({ label, value, color, border }: { label: string; value: string; color?: string; border?: boolean }) {
  return (
    <View style={{ flex: 1, paddingVertical: S.s + 2, paddingHorizontal: S.s, borderLeftWidth: border ? 1 : 0, borderLeftColor: C.line }}>
      <Mono size={9.5}>{label}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: 19, color: color ?? C.ink, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  )
}

function Node(p: { date: string; title: string; body?: string; tag?: string; tagColor?: string; right?: string; rightColor?: string; rightLabel?: string; dot: string; last?: boolean }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: 20, alignItems: 'center' }}>
        <View style={{ width: 11, height: 11, borderRadius: 999, backgroundColor: p.dot, marginTop: 3 }} />
        {!p.last ? <View style={{ flex: 1, width: 2, backgroundColor: C.ink, opacity: 0.25, marginVertical: 2 }} /> : null}
      </View>
      <View style={{ flex: 1, paddingLeft: S.s, paddingBottom: p.last ? 0 : S.l, flexDirection: 'row', gap: S.s }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
            {p.date ? <Mono size={TS.label}>{p.date}</Mono> : null}
            {p.tag ? <Text style={{ fontFamily: F.monoBold, fontSize: 9.5, color: p.tagColor, letterSpacing: 0.8 }}>{p.tag}</Text> : null}
          </View>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 14.5, color: C.ink, marginTop: 2 }}>{p.title}</Text>
          {p.body ? <Body size={TS.small} color={C.mute}>{p.body}</Body> : null}
        </View>
        {p.right ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Mono size={9}>{p.rightLabel}</Mono>
            <Text style={{ fontFamily: F.monoBold, fontSize: 13.5, color: p.rightColor }}>{p.right}</Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}
