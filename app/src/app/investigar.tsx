/**
 * Investigar as carteiras por trás de uma pista: o que cada uma fez neste token,
 * como vai a carteira inteira, e para onde seguir (ao vivo, rastro completo, explorador).
 */
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Body, CALC, Card, FATO, Foot, Link, Mono, SectionHead, Tag, Tap } from '../components/ui'
import { block0, pct, short, usd, usdShort, when } from '../lib/analysis'
import { loadToken, loadWalletInToken, useAsync, type WalletInToken } from '../lib/data'
import { loc, t, tp } from '../lib/i18n'
import { safeOpen, walletUrl } from '../lib/links'
import { useProfile } from '../lib/profile'
import { useKinds, type KindRow } from '../lib/kinds'
import { CommunityTags } from '../components/Community'
import { KindTag, MyLabel, NoteLink, NoteText, notPerson } from '../components/WalletTags'
import { C, F, S, TS } from '../theme'

const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const B0 = '#B5651D'
const PAGE = 8
const num = (x: any) => parseFloat(x ?? '0') || 0
const signed = (v: number) => (v < 0 ? '−' : '+') + usdShort(Math.abs(v))

export default function Investigar() {
  const p = useLocalSearchParams<{ token: string; wallets?: string; title?: string }>()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const token = SOL.test(p.token ?? '') ? p.token! : ''
  const list = useMemo(() => [...new Set((p.wallets ?? '').split(',').filter((w) => SOL.test(w)))].slice(0, 30), [p.wallets])
  const rep = useAsync(() => loadToken(token), [token])
  const r = rep.data
  const dev = r?.info?.developer_address ?? null
  const b0 = r ? block0(r.curveTrades, dev)?.buyers ?? [] : []

  const [shown, setShown] = useState(PAGE)
  const kinds = useKinds(list.slice(0, shown), Object.fromEntries((r?.holders ?? []).map((h) => [h.address, h.label])))
  const [rows, setRows] = useState<Record<string, WalletInToken | 'err'>>({})
  // Lê as carteiras de 3 em 3, para não estourar o limite da API.
  useEffect(() => {
    if (!r) return
    let live = true
    const todo = list.slice(0, shown).filter((w) => !rows[w])
    ;(async () => {
      for (let i = 0; i < todo.length && live; i += 3) {
        const part = await Promise.all(todo.slice(i, i + 3).map((w) => loadWalletInToken(w, token, r).catch(() => 'err' as const)))
        if (!live) return
        setRows((o) => {
          const n = { ...o }
          todo.slice(i, i + 3).forEach((w, k) => (n[w] = part[k]))
          return n
        })
      }
    })()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, shown, list.join(',')])

  // Pools, cofres, staking e corretoras ficam fora das somas: não são uma pessoa negociando.
  const done = list.filter((w) => !notPerson(kinds[w])).map((w) => rows[w]).filter((x): x is WalletInToken => !!x && x !== 'err')
  const skipped = list.slice(0, shown).filter((w) => notPerson(kinds[w])).length
  const bought = done.reduce((s, x) => s + inToken(x).bought, 0)
  const sold = done.reduce((s, x) => s + inToken(x).sold, 0)
  const result = done.reduce((s, x) => s + (inToken(x).result ?? 0), 0)
  const holdPct = done.reduce((s, x) => s + (x.holder ? num(x.holder.percentage) : 0), 0)
  const stillIn = done.filter((x) => x.holder || (x.stat && num(x.stat.total_buy_token_amount) > num(x.stat.total_sell_token_amount) * 1.01)).length

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 4, paddingHorizontal: S.xl - 4, paddingBottom: S.xl }}>
        <Tap onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Voltar')} style={{ height: 40, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>‹ {t('Voltar')}</Text>
        </Tap>
        <Mono size={TS.label} color={C.red} bold style={{ letterSpacing: 1 }}>{t('INVESTIGAÇÃO')} · {r?.info?.symbol ?? '…'}</Mono>
        <Text style={{ fontFamily: F.serif, fontSize: 26, color: C.ink, letterSpacing: -0.4, marginTop: 2 }}>{p.title ? String(p.title).slice(0, 120) : t('As carteiras por trás da pista')}</Text>
        <Body style={{ marginTop: S.xs }}>{tp(list.length, '{n} carteira investigada.', '{n} carteiras investigadas.')}</Body>

        {rep.loading ? <ActivityIndicator color={C.ink} style={{ marginTop: S.xl }} /> : null}
        {rep.error ? <Body color={C.red} style={{ marginTop: S.l }}>{rep.error}</Body> : null}

        {done.length ? (
          <Card style={{ marginTop: S.m }}>
            <Mono size={TS.label} color={C.ink} bold>{t('JUNTAS, NESTE TOKEN')}</Mono>
            <View style={{ flexDirection: 'row', marginTop: S.s }}>
              <Stat label={`${FATO} ${t('COMPRARAM')}`} value={usdShort(bought)} />
              <Stat label={`${FATO} ${t('VENDERAM')}`} value={usdShort(sold)} />
              <Stat label={`${FATO} ${t('RESULTADO')}`} value={signed(result)} color={result >= 0 ? C.green : C.red} />
            </View>
            <Body size={12.5} style={{ marginTop: S.s }}>
              {t('{a} de {b} ainda seguram o token', { a: stillIn, b: done.length })}
              {holdPct > 0 ? ' · ' + t('as que estão entre as maiores somam {p}% do total', { p: holdPct.toLocaleString(loc(), { maximumFractionDigits: 2 }) }) : ''}.
            </Body>
            <Mono size={9.5} style={{ marginTop: S.xs }}>
              {t('SOMA DAS {n} CARTEIRAS JÁ LIDAS', { n: done.length })}
              {skipped ? ' · ' + tp(skipped, '{n} POOL OU COFRE FORA DA SOMA', '{n} POOLS OU COFRES FORA DA SOMA') : ''}
            </Mono>
          </Card>
        ) : null}

        <SectionHead title={t('CARTEIRA POR CARTEIRA')} />
        {list.slice(0, shown).map((w, i) => (
          <WalletCard key={w} w={w} i={i} row={rows[w]} dev={dev} b0={b0} k={kinds[w]} />
        ))}
        {shown < list.length ? <Link label={t('Investigar mais {n}', { n: Math.min(PAGE, list.length - shown) })} onPress={() => setShown((s) => s + PAGE)} style={{ marginTop: S.s }} /> : null}

        <Foot>{t('DADOS: COINGECKO (PNL E NEGOCIAÇÕES DE CADA CARTEIRA) · PAPÉIS (CRIADOR, BLOCO 0) E SOMAS: CALCULADOS PELO PAPER TRAIL · NÃO IDENTIFICA PESSOAS')}</Foot>
      </ScrollView>
    </View>
  )
}

function inToken(x: WalletInToken) {
  // O PnL da CoinGecko pode atrasar em relação aos negócios: vale o maior dos dois.
  const tb = x.trades.filter((v) => v[2] === 'buy').reduce((s, v) => s + v[3], 0)
  const ts = x.trades.filter((v) => v[2] === 'sell').reduce((s, v) => s + v[3], 0)
  const bought = Math.max(x.stat ? num(x.stat.total_buy_usd) : 0, tb)
  const sold = Math.max(x.stat ? num(x.stat.total_sell_usd) : 0, ts)
  const result = x.stat ? num(x.stat.realized_pnl_usd) + num(x.stat.unrealized_pnl_usd) : null
  return { bought, sold, result }
}

function WalletCard({ w, i, row, dev, b0, k }: { w: string; i: number; row?: WalletInToken | 'err'; dev: string | null; b0: string[]; k?: KindRow }) {
  const router = useRouter()
  const { follow, profile } = useProfile()
  const following = profile.follows.some((f) => f.address === w)
  const x = row && row !== 'err' ? row : null
  const it = x ? inToken(x) : null
  const first = x?.trades[0]
  const last = x?.trades[x.trades.length - 1]
  return (
    <Card style={{ marginTop: S.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, flexWrap: 'wrap' }}>
        <Mono size={12} color={C.ink} bold>{i + 1}. {short(w)}</Mono>
        <MyLabel address={w} />
        <KindTag k={k} showWallet />
        {w === dev ? <Tag text={t('CRIADOR')} color={C.red} /> : null}
        {b0.includes(w) ? <Tag text={t('BLOCO 0')} color={B0} /> : null}
        {x?.holder ? <Tag text={t('#{r} MAIORES · {p}%', { r: x.holder.rank, p: num(x.holder.percentage).toLocaleString(loc(), { maximumFractionDigits: 2 }) })} color={C.ink} /> : null}
      </View>
      <NoteText address={w} />
      {x && it && !notPerson(k) && w !== dev ? (
        <View style={{ flexDirection: 'row', gap: S.s, marginTop: S.s, alignItems: 'baseline' }}>
          <Mono size={TS.label} color={C.ink} bold>{CALC} {t('PADRÃO')}</Mono>
          <Text style={{ flex: 1, fontFamily: F.sansSemi, fontSize: 14, color: C.ink }}>{pattern(x, it, b0.includes(w))}</Text>
        </View>
      ) : null}
      {k && k.kind !== 'wallet' && k.kind !== 'empty' ? <Body size={12.5} color={C.mute} style={{ marginTop: S.xs }}>{kindHint(k)}</Body> : null}
      {!row ? <ActivityIndicator color={C.ink} style={{ marginTop: S.s, alignSelf: 'flex-start' }} /> : null}
      {row === 'err' ? <Body color={C.red} style={{ marginTop: S.s }}>{t('Não consegui ler essa carteira agora.')}</Body> : null}
      {x && it && !notPerson(k) ? (
        <>
          <View style={{ flexDirection: 'row', marginTop: S.s, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
            <Stat label={t('COMPROU')} value={usdShort(it.bought)} />
            <Stat label={t('VENDEU')} value={usdShort(it.sold)} />
            <Stat label={t('RESULTADO')} value={it.result == null ? '—' : signed(it.result)} color={it.result == null ? C.ink : it.result >= 0 ? C.green : C.red} />
          </View>
          {first ? (
            <Body size={12.5} style={{ marginTop: S.s }}>
              {t('Primeira negociação vista: {k} de {v} em {d}.', { k: first[2] === 'buy' ? t('compra') : t('venda'), v: usd(first[3], first[3] < 100 ? 2 : 0), d: when(first[1]) })}
              {last && last !== first ? ' ' + t('Última: {k} de {v} em {d}.', { k: last[2] === 'buy' ? t('compra') : t('venda'), v: usd(last[3], last[3] < 100 ? 2 : 0), d: when(last[1]) }) : ''}
            </Body>
          ) : x.stat ? null : (
            <Body size={12.5} color={C.mute} style={{ marginTop: S.s }}>{t('Não encontrei negociações desta carteira neste token no período disponível.')}</Body>
          )}
          {x.overall && x.overall.tokens > 0 ? (
            <Body size={12.5} style={{ marginTop: S.xs }}>
              <Text style={{ fontFamily: F.sansSemi }}>{t('A carteira inteira:')} </Text>
              {t('negociou {n} tokens · realizou {r} · em aberto {u}', { n: x.overall.tokens.toLocaleString(loc()), r: signed(x.overall.realized), u: signed(x.overall.unrealized) })}
            </Body>
          ) : null}
          <Mono size={9.5} style={{ marginTop: 2 }}>{FATO} {t('PNL E NEGOCIAÇÕES DA COINGECKO')} · {CALC} {t('PAPÉIS DO PAPER TRAIL')}</Mono>
        </>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.l, marginTop: S.xs }}>
        <Link label={following ? t('Ver ao vivo') : t('Seguir ao vivo')} onPress={() => { follow(w, w === dev ? t('Criador') : ''); router.push({ pathname: '/pistas', params: { wallet: w } }) }} />
        <Link label={t('Rastro completo')} onPress={() => router.push({ pathname: '/story/[addr]', params: { addr: w } })} />
        <Link label="Solscan" onPress={() => safeOpen(walletUrl('solana', w))} />
        <NoteLink address={w} />
      </View>
      {!notPerson(k) ? <CommunityTags target={w} kind="wallet" compact /> : null}
    </Card>
  )
}

function Stat({ label, value, color = C.ink }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flex: 1, paddingVertical: S.s }}>
      <Mono size={9.5}>{label}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: 18, color }}>{value}</Text>
    </View>
  )
}

/** Uma frase sobre o que o tipo de conta quer dizer para quem investiga. */
function kindHint(k: KindRow) {
  switch (k.kind) {
    case 'pool':
      return t('É uma pool de liquidez ({v}): o dinheiro dela é de quem negocia, não de uma pessoa.', { v: k.via })
    case 'curve':
      return t('É a curva de lançamento ({v}): guarda os tokens ainda não vendidos.', { v: k.via })
    case 'stake':
      return t('É uma conta de staking: SOL travado para validar a rede.')
    case 'lock':
      return t('É um cofre de bloqueio ({v}): os tokens só saem nas datas combinadas.', { v: k.via })
    case 'multisig':
      return t('É uma multisig ({v}): precisa de várias assinaturas para mover. Comum em equipes e tesourarias.', { v: k.via })
    case 'exchange':
      return t('É uma carteira de corretora ({v}): junta o dinheiro de muitos clientes.', { v: k.via })
    case 'program':
      return t('É um programa, não uma carteira.')
    default:
      return t('É uma conta controlada por um programa (cofre, escrow ou protocolo), não por uma pessoa.')
  }
}

/** O comportamento da carteira neste token, numa frase. Regras simples do Paper Trail, à vista no código. */
function pattern(x: WalletInToken, it: { bought: number; sold: number }, inB0: boolean): string {
  const boughtTok = x.stat ? num(x.stat.total_buy_token_amount) : 0
  const soldTok = x.stat ? num(x.stat.total_sell_token_amount) : 0
  const out = Math.max(boughtTok ? soldTok / boughtTok : 0, it.bought ? it.sold / it.bought : 0)
  const first = x.trades[0]
  const last = x.trades[x.trades.length - 1]
  const minutes = first && last ? (Date.parse(last[1]) - Date.parse(first[1])) / 60000 : null
  if (x.overall && x.overall.tokens >= 300) return t('Opera sem parar: negociou {n} tokens diferentes. Comportamento de robô ou trader de alta frequência.', { n: x.overall.tokens.toLocaleString(loc()) })
  if (inB0 && out >= 0.9) return t('Sniper: comprou no primeiro bloco e já vendeu quase tudo.')
  if (inB0) return t('Entrou no lançamento e ainda segura.')
  if (out >= 0.9 && minutes != null && minutes <= 15 && x.trades.length >= 2) return t('Entrou e saiu em {n} min.', { n: Math.max(1, Math.round(minutes)) })
  if (out >= 0.9) return t('Já saiu: vendeu quase tudo o que comprou.')
  if (out <= 0.05 && it.bought > 0) return t('Só comprou até agora e segura.')
  if (out > 0.05) return t('Vendeu {p} do que comprou e segura o resto.', { p: pct(Math.min(1, out), 0) })
  return t('Sem negócios suficientes para ler um padrão.')
}
