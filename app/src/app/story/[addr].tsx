import { useLocalSearchParams, useRouter } from 'expo-router'
import { Cover } from '../../components/Cover'
import { Loading } from '../../components/Loading'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ScrollView, Share, Text, View } from 'react-native'
import { Tap as Pressable } from '../../components/ui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Body, Foot, Mono } from '../../components/ui'
import { ShareCase } from '../../components/ShareCase'
import { Lockup } from '../../components/Logo'
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg'
import { clock, operation, price, qty, short, signedUsd, tick, unknownResult, usdShort, when, type OpEvent, type Operation } from '../../lib/analysis'
import { NETWORK_NAME, loadWallet, networkOf, resolveSymbols, symbolOf, useAsync, useEntry, type Entry } from '../../lib/data'
import { C, F, S, TS } from '../../theme'
import { loc, t, tp } from '../../lib/i18n'
import { safeOpen, txUrl, walletUrl } from '../../lib/links'

const num = (x: any) => parseFloat(x ?? '0') || 0
const n = num
const SOL_MINT = 'So11111111111111111111111111111111111111112'
const DAY3 = 3 * 86400e3
/** Um salto do dinheiro: a negociação que veio logo antes ou logo depois, em outro token. */
type Hop = { addr: string; usd: number; at: string }
const attr = (x: any) => x?.attributes ?? x
/** Uma transação pode ter várias pernas (USDC → SOL → token). Juntamos as pernas para achar o que entrou e o que saiu de verdade. */
type Tx = { hash: string; at: string; usd: number; ins: string[]; outs: string[] }
function txsOf(trades: any[]): Tx[] {
  const m = new Map<string, any[]>()
  for (const x of trades) { const a = attr(x); if (!a?.tx_hash) continue; m.set(a.tx_hash, [...(m.get(a.tx_hash) ?? []), a]) }
  return [...m].map(([hash, ls]) => {
    const from = new Set<string>(ls.map((a) => a.from_token_address)), to = new Set<string>(ls.map((a) => a.to_token_address))
    return { hash, at: ls[0].block_timestamp, usd: Math.max(...ls.map((a) => num(a.volume_in_usd))), ins: [...from].filter((x) => !to.has(x)), outs: [...to].filter((x) => !from.has(x)) }
  }).sort((x, y) => x.at.localeCompare(y.at))
}
/** A moeda real do outro lado: o que a venda virou no fim da rota, ou com o que a compra foi paga no começo dela. */
function realVia(all: Tx[], e: OpEvent, self: string) {
  const mine = all.filter((x) => e.txs.includes(x.hash))
  const side = mine.flatMap((x) => (e.kind === 'sell' ? x.outs : x.ins)).filter((x) => x !== self)
  return side[0] ?? e.via
}
/** Para onde foi (depois de vender) ou de onde veio (antes de comprar), em até 3 dias. */
const BASE = new Set([SOL_MINT, '11111111111111111111111111111111', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB'])
function hopOf(all: Tx[], e: OpEvent, self: string): Hop | null {
  const via = realVia(all, e, self)
  // Troca direta por outro token (não SOL nem dólar): o salto é a própria troca.
  if (!BASE.has(via)) return { addr: via, usd: e.usd, at: e.end ?? e.at }
  if (e.kind === 'sell') {
    const t0 = Date.parse(e.end ?? e.at)
    const x = all.find((x) => !e.txs.includes(x.hash) && x.ins.includes(via) && Date.parse(x.at) > t0 && Date.parse(x.at) - t0 < DAY3 && x.outs.some((o) => o !== self && o !== via))
    return x ? { addr: x.outs.find((o) => o !== self && o !== via)!, usd: x.usd, at: x.at } : null
  }
  const t0 = Date.parse(e.at)
  const x = [...all].reverse().find((x) => !e.txs.includes(x.hash) && x.outs.includes(via) && Date.parse(x.at) < t0 && t0 - Date.parse(x.at) < DAY3 && x.ins.some((o) => o !== self && o !== via))
  return x ? { addr: x.ins.find((o) => o !== self && o !== via)!, usd: x.usd, at: x.at } : null
}

export default function Story() {
  const { addr } = useLocalSearchParams<{ addr: string }>()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const w = useAsync(() => loadWallet(addr), [addr])
  const net = networkOf(addr)

  const ops = useMemo<Operation[]>(() => {
    const st = w.data?.pnl?.token_stats ?? []
    return [...st]
      .filter((s) => num(s.total_buy_usd) + num(s.total_sell_usd) >= 1)
      .sort((a, b) => num(b.total_buy_usd) + num(b.total_sell_usd) - num(a.total_buy_usd) - num(a.total_sell_usd))
      .slice(0, 20)
      .map((s) => {
        const known = (w.data?.balances?.length ?? 0) > 0
        const b = w.data?.balances?.find((x) => x.address === s.address)
        return operation(s, w.data?.trades ?? [], known ? (b ? { amount: n(b.balance), usd: n(b.value_usd) } : null) : undefined)
      })
  }, [w.data])
  const [sel, setSel] = useState(0)
  const op = ops[Math.min(sel, ops.length - 1)]
  const stats: any[] = w.data?.pnl?.token_stats ?? []
  // Nomes dos tokens que só aparecem nas trocas (fora da lista de resultados).
  const [, setNames] = useState(0)
  useEffect(() => {
    const tr: any[] = w.data?.trades ?? []
    if (!tr.length) return
    resolveSymbols(net, tr.flatMap((x) => [attr(x).from_token_address, attr(x).to_token_address])).then(() => setNames((k) => k + 1)).catch(() => {})
  }, [w.data, net])
  // Nome e resultado de qualquer token da carteira, para contar para onde o dinheiro foi.
  const look = (a: string) => {
    const o = ops.find((x) => x.address === a)
    const st = stats.find((x) => x.address === a)
    const sym = a === SOL_MINT || a === '11111111111111111111111111111111' ? 'SOL' : o?.symbol ?? st?.symbol ?? symbolOf(net, a)
    // Token que usa nome de moeda grande sem ser ela (ex.: memecoin chamada USDC): mostra o endereço junto.
    const fake = /^(USDC|USDT|SOL|WSOL|USD1)$/i.test(sym) && !BASE.has(a)
    // Dois tokens diferentes com o mesmo nome na carteira (ex.: dois MELANIA): o endereço separa um do outro.
    const norm = (x: string) => x.replace(/^\$+/, '').toUpperCase()
    const twin = ops.some((x) => x.address !== a && norm(x.symbol ?? '') === norm(sym))
    const res = o ? (unknownResult(o) ? null : o.realized + (o.verified ? o.unrealized ?? 0 : 0)) : st ? num(st.realized_pnl_usd) + num(st.unrealized_pnl_usd) : null
    return { sym: fake || twin ? `${sym} (${short(a)})` : sym, res, pick: o ? () => setSel(ops.indexOf(o)) : undefined }
  }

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
              const open = unknownResult(o)
              return (
                <Pressable key={o.address} onPress={() => setSel(i)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                  style={{ paddingHorizontal: S.m, paddingVertical: S.s, borderRadius: 12, borderWidth: 1, borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent' }}>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: on ? C.paper : C.ink }}>{look(o.address).sym}</Text>
                  <Text style={{ fontFamily: F.monoBold, fontSize: 11, color: on ? C.paper : open ? C.mute : res >= 0 ? C.green : C.red }}>{open ? '—' : signedUsd(res)}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
        ) : null}

        {op ? <OpView op={op} wallet={addr} net={net} trades={w.data?.trades ?? []} look={look} /> : null}
        <Foot>{t("DADOS: COINGECKO · DATAS EXATAS SÓ DOS ÚLTIMOS 7 DIAS · RESULTADO POR VENDA É ESTIMADO PELO PREÇO MÉDIO DE COMPRA")}</Foot>
      </ScrollView>
    </View>
  )
}


type Look = (a: string) => { sym: string; res: number | null; pick?: () => void }
function OpView({ op, wallet, net, trades, look }: { op: Operation; wallet: string; net: string; trades: any[]; look: Look }) {
  const result = op.realized + (op.verified ? op.unrealized ?? 0 : 0)
  const stuck = op.verified && op.held > 0 && op.unrealized != null && op.unrealized < -0.005
  const dated = op.events.slice(-10)
  const hidden = op.events.length - dated.length
  // A primeira entrada do token, lida na blockchain (a CoinGecko só data os negócios dos últimos 7 dias).
  // SOL nativo não tem conta de token: não há o que procurar.
  const ent = useEntry(wallet, op.address, net === 'solana' && op.address !== 'So11111111111111111111111111111111111111112')
  const [card, setCard] = useState(false)
  const first = ent.e
  // Sem compra: os tokens chegaram de graça (airdrop, transferência, recompensa).
  const free = op.buyUsd < 0.01 && op.sellUsd > 0 && first?.kind !== 'buy'
  // Quanto entrou: o que a CoinGecko soma das compras; sem isso, o que a primeira compra na blockchain custou.
  const buyIn = op.buyUsd >= 0.01 ? op.buyUsd : first?.kind === 'buy' ? first.paidUsd ?? first.usd ?? 0 : 0
  const holds = op.held > 0 && op.heldCost >= 0.01 && op.verified
  const out = !(op.held > 0 && op.heldCost >= 0.01) && op.movedOut <= 0
  const v = usdShort(Math.abs(result))
  // Nome com o endereço quando a carteira tem outro token com o mesmo nome (o mesmo das abas).
  const s = look(op.address).sym
  // A frase "colocou A e tirou B: ganhou V" só é verdade quando B − A dá V. Quando a carteira não vendeu tudo o que
  // comprou (ou mandou parte para outra carteira), a CoinGecko conta o custo médio só da parte vendida: aí a frase
  // diz isso, em vez de sugerir uma subtração que não fecha.
  const expected = op.sellUsd + (holds ? op.heldNow ?? 0 : 0) - buyIn
  // Fecha quando a diferença é só arredondamento (2%) e o sinal é o mesmo: "tirou menos e ganhou" nunca passa.
  const sameSign = Math.max(Math.abs(expected), Math.abs(result)) < 0.5 || Math.sign(expected) === Math.sign(result)
  const fits = sameSign && Math.abs(expected - result) <= Math.max(1, 0.02 * Math.max(Math.abs(result), buyIn, op.sellUsd))
  // Uma frase que conta a história inteira antes dos detalhes.
  const open = unknownResult(op)
  const movedCost = op.movedOut * op.avgBuy
  const story = open
    ? t('Comprou {a} de {s} e não vendeu. Os tokens já não estão na carteira: saíram sem venda (para outra carteira ou queimados). Sem venda, não dá para saber se ganhou ou perdeu.', { s, a: usdShort(buyIn) })
    : !free && !fits
    ? t('Comprou {a} e vendeu {b} de {s}. Não vendeu exatamente o que comprou, então o resultado conta o preço médio de compra só da parte vendida{h}: {v}.', {
        s,
        a: usdShort(buyIn),
        b: usdShort(op.sellUsd),
        h: holds ? t(', mais o valor de hoje do que ainda tem') : '',
        v: signedUsd(result),
      })
    : free
    ? out
      ? t('Esta carteira não comprou {s}: os tokens chegaram de graça. Vendeu tudo e recebeu {v}.', { s, v: usdShort(op.sellUsd) })
      : t('Esta carteira não comprou {s}: os tokens chegaram de graça. Já vendeu {v} e ainda tem uma parte.', { s, v: usdShort(op.sellUsd) })
    : holds
      ? t('Colocou {a} em {s}, já tirou {b} e ainda tem {c} lá.', { s, a: usdShort(buyIn), b: usdShort(op.sellUsd), c: usdShort(op.heldNow ?? 0) })
      : result >= 0
        ? t('Colocou {a} em {s} e tirou {b}: ganhou {v}.', { s, a: usdShort(buyIn), b: usdShort(op.sellUsd), v })
        : t('Colocou {a} em {s} e tirou {b}: perdeu {v}.', { s, a: usdShort(buyIn), b: usdShort(op.sellUsd), v })
  // O que foi vendido ou comprado antes da semana com datas.
  const datedSell = op.events.filter((e) => e.kind === 'sell').reduce((a, e) => a + e.usd, 0)
  const datedBuy = op.events.filter((e) => e.kind === 'buy').reduce((a, e) => a + e.usd, 0)
  const oldSell = Math.max(0, op.sellUsd - datedSell)
  const oldBuy = Math.max(0, op.buyUsd - datedBuy)
  const oldParts = [
    op.undatedBuys ? tp(op.undatedBuys, 'Comprou 1 vez', 'Comprou {n} vezes') + (oldBuy >= 0.01 ? ' ' + t('({v})', { v: usdShort(oldBuy) }) : '') : '',
    op.undatedSells ? tp(op.undatedSells, 'Vendeu 1 vez', 'Vendeu {n} vezes') + (oldSell >= 0.01 ? ' ' + t('({v})', { v: usdShort(oldSell) }) : '') : '',
  ].filter(Boolean)
  const day = (iso: string) => new Date(iso).toLocaleDateString(loc(), { day: '2-digit', month: 'short' }).replace('.', '').toUpperCase()
  const fullDay = (sec: number) => new Date(sec * 1000).toLocaleDateString(loc(), { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '').toUpperCase()
  const paid = first ? (first.paidUsd ? usdShort(first.paidUsd) : first.paidSol ? `${first.paidSol.toLocaleString(loc(), { maximumFractionDigits: 3 })} SOL` : null) : null
  return (
    <View style={{ marginTop: S.xl }}>
      {/* Um número só: o resultado. A frase explica de onde ele vem. */}
      <Mono size={TS.label} bold color={C.ink} style={{ letterSpacing: 1.2 }}>{open ? t('RESULTADO EM ABERTO: {s}', { s }) : result >= 0 ? t('GANHOU COM {s}', { s }) : t('PERDEU COM {s}', { s })}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: 40, lineHeight: 46, color: open ? C.mute : result >= 0 ? C.green : C.red, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{open ? '—' : signedUsd(result)}</Text>
      <Body style={{ marginTop: S.xs }}>{story}</Body>
      {/* Vendeu uma parte e o resto saiu da carteira sem venda: o resultado é só da parte vendida. */}
      {!open && !BASE.has(op.address) && movedCost >= 1 && op.sellUsd >= 0.01 ? (
        <Body size={TS.small} color={C.mute} style={{ marginTop: S.xs }}>
          {t('O resto ({v} pelo preço de compra) saiu da carteira sem venda, para outra carteira ou queimado, e não entra no resultado.', { v: usdShort(movedCost) })}
        </Body>
      ) : null}
      {/* Vendeu mais do que comprou: o resto chegou sem compra e entra no resultado com custo zero. */}
      {!free && !BASE.has(op.address) && op.boughtQty > 0 && op.soldQty > op.boughtQty * 1.05 ? (
        <Body size={TS.small} color={C.mute} style={{ marginTop: S.xs }}>
          {t('Vendeu {a} {s}, mas comprou só {b}. Os outros {c} chegaram sem compra (airdrop, transferência ou recompensa) e entram no resultado com custo zero.', { s, a: qty(op.soldQty), b: qty(op.boughtQty), c: qty(op.soldQty - op.boughtQty) })}
        </Body>
      ) : null}
      {BASE.has(op.address) ? (
        <Body size={TS.small} color={C.mute} style={{ marginTop: S.xs }}>{t('{s} é usado como dinheiro para comprar e vender outros tokens, por isso entra e sai muitas vezes. O que importa é o resultado.', { s })}</Body>
      ) : null}

      {/* Roteiro: do mais antigo ao agora */}
      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.xl, letterSpacing: 1.2 }}>{t('PASSO A PASSO')}</Mono>
      <View style={{ marginTop: S.m }}>
        {first ? (
          <Node
            date={(first.partial ? t('ATÉ {d}', { d: fullDay(first.at) }) : fullDay(first.at)) + ' · ' + t('PRIMEIRA ENTRADA')}
            title={first.kind === 'buy' ? t('Comprou {q} {s}', { q: qty(first.amount), s }) : t('Recebeu {q} {s} sem comprar', { q: qty(first.amount), s })}
            body={
              first.kind === 'buy'
                ? [paid ? t('Pagou {v}', { v: paid }) : '', first.usd != null ? t('valiam {v} naquele dia', { v: usdShort(first.usd) }) : ''].filter(Boolean).join(' · ') + '.'
                : (first.usd != null ? t('Valiam {v} naquele dia.', { v: usdShort(first.usd) }) + ' ' : '') + t('Airdrop, transferência de outra carteira ou recompensa.')
            }
            dot={first.kind === 'buy' ? C.ink : C.purple}
            extra={<TxLink net={net} txs={[first.sig]} />}
          />
        ) : net === 'solana' && op.address !== 'So11111111111111111111111111111111111111112' && !ent.done ? (
          <Node date={t('PRIMEIRA ENTRADA')} title={t('Procurando na blockchain…')} dot={C.line} />
        ) : free ? (
          <Node date={t('NO COMEÇO')} title={t('Recebeu {s} sem comprar', { s })} body={t('Airdrop, transferência de outra carteira ou recompensa.')} dot={C.purple} />
        ) : null}
        {oldParts.length ? (
          <Node
            date={dated.length ? t('ANTES DE {d}', { d: day(dated[0].at) }) : t('SEM DATA')}
            title={oldParts.join(' · ')}
            body={[op.undatedBuys && op.avgBuy > 0 ? t('preço médio de compra {p}', { p: price(op.avgBuy) }) : '', op.undatedSells && op.avgSell > 0 ? t('preço médio de venda {p}', { p: price(op.avgSell) }) : ''].filter(Boolean).join(' · ')}
            dot={C.mute}
          />
        ) : null}
        {hidden > 0 ? <Node date="" title={t('+{n} grupos de negociações mais antigos nesta semana', { n: hidden })} dot={C.line} /> : null}
        {dated.map((e, i) => (
          <Node
            key={i}
            date={day(e.at)}
            title={t(e.kind === 'buy' ? 'Comprou {q} {s} por {v}' : 'Vendeu {q} {s} por {v}', { q: qty(e.amount), s, v: usdShort(e.usd) })}
            body={
              (e.count && e.count > 1
                ? tp(e.count, 'em 1 vez', 'em {n} vezes') + (e.end ? ' ' + (clock(e.at) === clock(e.end) ? t('às {a}', { a: clock(e.at) }) : t('entre {a} e {b}', { a: clock(e.at), b: clock(e.end) })) : '')
                : t('às {a}', { a: clock(e.at) })) +
              ' · ' + t(e.count && e.count > 1 ? 'preço médio {p}' : 'a {p}', { p: price(e.price) })
            }
            right={e.realized != null && Math.abs(e.realized) >= 0.01 ? signedUsd(e.realized) : undefined}
            rightColor={(e.realized ?? 0) >= 0 ? C.green : C.red}
            rightLabel={(e.realized ?? 0) >= 0 ? t('GANHOU') : t('PERDEU')}
            dot={e.kind === 'buy' ? C.ink : C.gold}
            extra={<>
              <Flow e={e} self={op.address} trades={trades} look={look} />
              <TxLink net={net} txs={e.txs} />
            </>}
          />
        ))}
        <Node
          last
          date={t('AGORA')}
          title={
            op.held > 0 && op.heldCost >= 0.01
              ? op.verified
                ? t('Ainda tem {q} {s}', { q: qty(op.held), s })
                : t('Saldo de {s} não informado', { s })
              : op.movedOut > 0
                ? t('{q} {s} saíram sem venda', { q: qty(op.movedOut), s })
                : t('Não tem mais {s}', { s })
          }
          body={
            op.held > 0 && op.heldCost >= 0.01
              ? op.verified
                ? t('Custaram {a}. Hoje valem {b}.', { a: usdShort(op.heldCost), b: usdShort(op.heldNow ?? 0) }) + (op.movedOut > 0 ? ' ' + t('Outros {q} saíram por transferência.', { q: qty(op.movedOut) }) : '')
                : t('A CoinGecko não informa saldos da {r}. Para ver o que ainda está na carteira, abra o explorador.', { r: NETWORK_NAME[net] })
              : op.movedOut > 0
                ? t('Saíram por transferência, marketplace ou ponte, não por venda. Toque em “ver transferências” abaixo para achar o destino.')
                : free
                  ? t('Vendeu tudo o que recebeu.')
                  : op.realized >= 0
                    ? t('Fechou com ganho de {v}.', { v: usdShort(op.realized) })
                    : t('Fechou com perda de {v}.', { v: usdShort(-op.realized) })
          }
          dot={stuck ? C.red : op.verified ? C.green : C.gold}
        />
      </View>

      {/* Sem resultado conhecido não há o que comprovar. */}
      {!open ? (
        <>
      <Pressable
        onPress={() => setCard(true)}
        accessibilityRole="button"
        style={{ marginTop: S.l, backgroundColor: C.ink, borderRadius: 12, paddingVertical: S.m, alignItems: 'center' }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.paper }}>{t('Gerar comprovante')}</Text>
        <Mono size={9.5} color={C.paper} style={{ marginTop: 2, opacity: 0.8 }}>{t('IMAGEM PARA O X E O WHATSAPP')}</Mono>
      </Pressable>
      <Pressable onPress={() => Share.share({ message: proof(op, wallet, net, first, trades, look, buyIn, result) }).catch(() => {})} accessibilityRole="button" style={{ alignSelf: 'center', paddingVertical: S.s }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t('Comprovante em texto, com o link de cada transação')}</Text>
      </Pressable>
        </>
      ) : null}
      <ShareCase
        visible={card}
        onClose={() => setCard(false)}
        custom={{ node: <ProofCard op={op} wallet={wallet} first={first} result={result} buyIn={buyIn} fits={fits} />, post: proofPost(op, net, first, result, wallet) }}
      />

      {op.movedOut > 0 ? (
        <Pressable onPress={() => safeOpen(walletUrl(net, wallet, op.address))} style={{ marginTop: S.s, marginLeft: 28 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t('Ver transferências de {s}', { s })} ›</Text>
        </Pressable>
      ) : null}
      {stuck ? (
        <View style={{ marginTop: S.l, borderLeftWidth: 4, borderLeftColor: C.red, backgroundColor: C.card, padding: S.m }}>
          <Mono size={TS.label} color={C.red} bold style={{ letterSpacing: 1 }}>{t("ONDE ESTÁ PRESO")}</Mono>
          <Text style={{ fontFamily: F.serifSemi, fontSize: TS.h2, color: C.ink, marginTop: S.xs }}>
            {t('{v} em {s}', { v: usdShort(-(op.unrealized ?? 0)), s })}
          </Text>
          <Body size={TS.small} style={{ marginTop: S.xs }}>
            {t('Você segura {q} {s} (conferido no saldo). Para esse dinheiro voltar, o preço precisa subir de {a} para {b}, o seu preço médio de compra.', { q: qty(op.held), s, a: price(op.heldNow && op.held ? op.heldNow / op.held : 0), b: price(op.avgBuy) })}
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

function Node(p: { extra?: ReactNode; date: string; title: string; body?: string; tag?: string; tagColor?: string; right?: string; rightColor?: string; rightLabel?: string; dot: string; last?: boolean }) {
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
          {p.extra}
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

/** Para onde o dinheiro foi depois de uma venda, ou de onde veio antes de uma compra. */
function Flow({ e, self, trades, look }: { e: OpEvent; self: string; trades: any[]; look: Look }) {
  const all = useMemo(() => txsOf(trades), [trades])
  if (!e.via) return null
  const via = look(realVia(all, e, self)).sym
  const hop = hopOf(all, e, self)
  if (!hop) {
    return <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.mute, marginTop: 4 }}>{e.kind === 'sell' ? t('→ Recebeu em {v}. Nenhuma compra logo depois.', { v: via }) : t('← Pagou com {v}.', { v: via })}</Text>
  }
  const d = look(hop.addr)
  const res = d.res
  const txt = e.kind === 'sell'
    ? t('→ O dinheiro foi para {s}: {v} em {d}', { s: d.sym, v: usdShort(hop.usd), d: when(hop.at) })
    : t('← O dinheiro veio da venda de {s} ({v})', { s: d.sym, v: usdShort(hop.usd) })
  return (
    <Pressable onPress={d.pick} disabled={!d.pick} style={{ marginTop: 6, borderLeftWidth: 2, borderLeftColor: C.line, paddingLeft: S.s }}>
      <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink }}>{txt}</Text>
      {res != null && Math.abs(res) >= 0.01 ? (
        <Text style={{ fontFamily: F.monoBold, fontSize: 12, color: res >= 0 ? C.green : C.red, marginTop: 1 }}>
          {(res >= 0 ? t('Em {s} ganhou {v}', { s: d.sym, v: usdShort(res) }) : t('Em {s} perdeu {v}', { s: d.sym, v: usdShort(-res) })) + (d.pick ? ' ›' : '')}
        </Text>
      ) : null}
    </Pressable>
  )
}

function TxLink({ net, txs }: { net: string; txs: string[] }) {
  const u = txs[0] ? txUrl(net, txs[0]) : null
  if (!u) return null
  return (
    <Pressable onPress={() => safeOpen(u)} accessibilityRole="link" style={{ marginTop: 4, alignSelf: 'flex-start' }}>
      <Text style={{ fontFamily: F.mono, fontSize: 11.5, color: C.ink, textDecorationLine: 'underline' }}>
        {t('ver na blockchain')} {short(txs[0])} ↗{txs.length > 1 ? ' ' + t('(+{n} transações)', { n: txs.length - 1 }) : ''}
      </Text>
    </Pressable>
  )
}

/** Texto do comprovante: cada passo com data, valor e link da transação, para conferir fora do app. */
function proof(op: Operation, wallet: string, net: string, first: Entry | null, trades: any[], look: Look, buyIn: number, result: number) {
  const L: string[] = []
  const dt = (iso: string) => new Date(iso).toLocaleString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const s = op.symbol
  const all = txsOf(trades)
  L.push(t('COMPROVANTE DE MOVIMENTAÇÕES · PAPER TRAIL'))
  L.push(t('Carteira: {w}', { w: wallet }))
  L.push(t('Token: {s} · {a}', { s, a: op.address }))
  L.push(t('Rede: {r}', { r: NETWORK_NAME[net as keyof typeof NETWORK_NAME] ?? net }))
  L.push(t('Gerado em: {d}', { d: dt(new Date().toISOString()) }))
  L.push('')
  let i = 1
  if (first) {
    L.push(`${i++}. ${dt(new Date(first.at * 1000).toISOString())} · ${t('PRIMEIRA ENTRADA')}${first.partial ? ' ' + t('(ou antes)') : ''}`)
    L.push('   ' + (first.kind === 'buy' ? t('Comprou {q} {s}', { q: qty(first.amount), s }) : t('Recebeu {q} {s} sem comprar', { q: qty(first.amount), s }))
      + (first.paidUsd ? ' · ' + t('Pagou {v}', { v: usdShort(first.paidUsd) }) : first.paidSol ? ' · ' + t('Pagou {v}', { v: first.paidSol.toLocaleString(loc(), { maximumFractionDigits: 3 }) + ' SOL' }) : '')
      + (first.usd != null ? ' · ' + t('valiam {v} naquele dia', { v: usdShort(first.usd) }) : ''))
    const u = txUrl(net, first.sig); if (u) L.push('   ' + u)
  }
  if (op.undatedBuys || op.undatedSells) {
    L.push(`${i++}. ${t('SEM DATA')} · ` + [op.undatedBuys ? tp(op.undatedBuys, 'Comprou 1 vez', 'Comprou {n} vezes') : '', op.undatedSells ? tp(op.undatedSells, 'Vendeu 1 vez', 'Vendeu {n} vezes') : ''].filter(Boolean).join(' · '))
  }
  for (const e of op.events) {
    L.push(`${i++}. ${dt(e.at)}${e.end ? ' – ' + clock(e.end) : ''} · ` + t(e.kind === 'buy' ? 'Comprou {q} {s} por {v}' : 'Vendeu {q} {s} por {v}', { q: qty(e.amount), s, v: usdShort(e.usd) })
      + ' · ' + t('a {p}', { p: price(e.price) }) + (e.realized != null && Math.abs(e.realized) >= 0.01 ? ' · ' + (e.realized >= 0 ? t('GANHOU') : t('PERDEU')) + ' ' + usdShort(Math.abs(e.realized)) : ''))
    if (e.via) {
      const hop = hopOf(all, e, op.address)
      if (hop) {
        const d = look(hop.addr)
        L.push('   ' + (e.kind === 'sell' ? t('→ O dinheiro foi para {s}: {v} em {d}', { s: d.sym, v: usdShort(hop.usd), d: when(hop.at) }) : t('← O dinheiro veio da venda de {s} ({v})', { s: d.sym, v: usdShort(hop.usd) }))
          + (d.res != null && Math.abs(d.res) >= 0.01 ? ' · ' + (d.res >= 0 ? t('Em {s} ganhou {v}', { s: d.sym, v: usdShort(d.res) }) : t('Em {s} perdeu {v}', { s: d.sym, v: usdShort(-d.res) })) : ''))
      }
    }
    for (const h of e.txs.slice(0, 5)) { const u = txUrl(net, h); if (u) L.push('   ' + u) }
    if (e.txs.length > 5) L.push('   ' + t('(+{n} transações)', { n: e.txs.length - 5 }))
  }
  L.push('')
  L.push(t('RESUMO') + ` · ${t('COMPROU')} ${buyIn >= 0.01 ? usdShort(buyIn) : '—'} · ${t('VENDEU')} ${op.sellUsd >= 0.01 ? usdShort(op.sellUsd) : '—'} · ${result >= 0 ? t('GANHOU') : t('PERDEU')} ${usdShort(Math.abs(result))}`)
  if (op.verified) L.push(op.held > 0 ? t('Ainda tem {q} {s}', { q: qty(op.held), s }) : t('Não tem mais {s}', { s }))
  L.push('')
  L.push(t('Fontes: CoinGecko API (negociações e resultado) e blockchain Solana (primeira entrada). Confira cada transação pelo link. Resultado por venda estimado pelo preço médio de compra. Não é documento oficial nem conselho financeiro.'))
  return L.join('\n')
}

/** Texto que acompanha a imagem do comprovante no X: curto, com o link da primeira transação para conferir. */
function proofPost(op: Operation, net: string, first: Entry | null, result: number, wallet: string) {
  const tx = first?.sig ?? op.events[0]?.txs[0]
  const u = tx ? txUrl(net, tx) : null
  // Em terceira pessoa: a carteira aberta pode não ser de quem posta (exemplo, carteira seguida).
  const p = { s: tick(op.symbol), w: short(wallet) }
  return (result >= 0 ? t('A carteira {w} ganhou {v} com {s}.', { ...p, v: usdShort(result) }) : t('A carteira {w} perdeu {v} com {s}.', { ...p, v: usdShort(-result) }))
    + ' ' + t('Cada passo confere na blockchain.') + (u ? '\n' + u : '') + '\n\n' + t('Feito com Paper Trail · dados CoinGecko')
}

/** Textura do cartão: papel quadriculado de caderno de contas, bem leve, com uma margem vermelha. */
function PaperTexture() {
  return (
    <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%">
      <Defs>
        <Pattern id="grid" width="14" height="14" patternUnits="userSpaceOnUse">
          <Path d="M14 0H0V14" fill="none" stroke={C.ink} strokeOpacity={0.12} strokeWidth={0.7} />
        </Pattern>
        <Pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse">
          <Circle cx="1" cy="1" r="0.45" fill={C.ink} fillOpacity={0.09} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#grid)" />
      <Rect width="100%" height="100%" fill="url(#dots)" />
      <Rect x="10" y="0" width="1" height="100%" fill={C.red} fillOpacity={0.4} />
    </Svg>
  )
}

/** A imagem do comprovante: o resultado em destaque, no formato 4:5 da linha do tempo, e como conferir. */
function ProofCard({ op, wallet, first, result, buyIn, fits }: { op: Operation; wallet: string; first: Entry | null; result: number; buyIn: number; fits: boolean }) {
  const [w, setW] = useState(0)
  const s = op.symbol
  const color = result >= 0 ? C.green : C.red
  const today = new Date().toLocaleDateString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric' })
  const since = first ? new Date(first.at * 1000).toLocaleDateString(loc(), { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '') : null
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ backgroundColor: C.paper, padding: 22, paddingLeft: 26, borderRadius: 12, overflow: 'hidden', minHeight: w ? w * 1.25 : undefined }}>
      <PaperTexture />
      <Lockup size={22} />
      <Mono size={9} color={C.ink} bold style={{ letterSpacing: 1.2, marginTop: 8 }}>{t('COMPROVANTE')} · {today}</Mono>
      <View style={{ height: 2, backgroundColor: C.ink, marginTop: 6 }} />
      <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 18 }}>
        <Text style={{ fontFamily: F.serif, fontSize: 34, color: C.ink, letterSpacing: -1 }} numberOfLines={1} adjustsFontSizeToFit>{tick(s)}</Text>
        <Mono size={9} style={{ marginTop: 2 }}>{t('CARTEIRA')} {short(wallet)} · {t('TOKEN')} {short(op.address)}</Mono>
        <Mono size={10} bold color={color} style={{ marginTop: 26, letterSpacing: 1.2 }}>{result >= 0 ? t('GANHOU COM {s}', { s }) : t('PERDEU COM {s}', { s })}</Mono>
        <Text style={{ fontFamily: F.serif, fontSize: 64, lineHeight: 72, color, letterSpacing: -2 }} numberOfLines={1} adjustsFontSizeToFit>{signedUsd(result)}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: 14, color: C.body, marginTop: 6 }}>{t('Comprou {a} e vendeu {b}.', { a: buyIn >= 0.01 ? usdShort(buyIn) : '—', b: usdShort(op.sellUsd) })}</Text>
        {!fits ? <Text style={{ fontFamily: F.sans, fontSize: 12, color: C.mute, marginTop: 2 }}>{t('Resultado pelo preço médio de compra da parte vendida.')}</Text> : null}
        {op.boughtQty > 0 && op.soldQty > op.boughtQty * 1.05 ? (
          <Text style={{ fontFamily: F.sans, fontSize: 12, color: C.mute, marginTop: 2 }}>{t('Parte do que vendeu chegou sem compra e conta com custo zero.')}</Text>
        ) : null}
        <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.mute, marginTop: 4 }}>
          {[tp(op.buys, '1 compra', '{n} compras'), tp(op.sells, '1 venda', '{n} vendas'), since ? t('desde {d}', { d: since }) : ''].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <View style={{ height: 1, backgroundColor: C.ink }} />
      <Mono size={7.5} style={{ marginTop: 6 }}>{t('CADA PASSO TEM LINK DA TRANSAÇÃO NO APP · DADOS: COINGECKO API E BLOCKCHAIN SOLANA · NÃO É DOCUMENTO OFICIAL')}</Mono>
    </View>
  )
}
