import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { Cover } from '../../components/Cover'
import { Loading } from '../../components/Loading'
import { Anchor, SectionScroll } from '../../components/Sections'
import { TokenIcon } from '../../components/TokenIcon'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Sankey } from '../../components/Sankey'
import { isAddress, pasted, TokenSearch } from '../../components/TokenSearch'
import { Sheet, Body, Card, FATO, Foot, Mono, Note, SectionHead, Tag, Tap as Pressable, Fine } from '../../components/ui'
import { MyLabel, NoteLink, NoteText } from '../../components/WalletTags'
import { Star } from '../../components/Star'
import { FlowReading } from '../../components/FlowReading'
import { Anatomy } from '../../components/Anatomy'
import { Explain } from '../../components/Explain'
import { Summary } from '../../components/Summary'
import { Chronicle } from '../../components/Chronicle'
import { Fold } from '../../components/Fold'
import { ageDaysOf } from '../../components/TokenPeriod'
import { News } from '../../components/News'
import { Project } from '../../components/Project'
import { TokenNote } from '../../components/TokenNote'
import { Converter } from '../../components/Converter'
import { isStable, StablePage } from '../../components/StablePage'
import { Quote } from '../../components/Quote'
import { block0, devMoves, devSellAfterGraduation, flow, qty, short, tick, usd, usdShort, when } from '../../lib/analysis'
import { Holders, PeriodCard, Periods, Story } from '../../components/TokenPeriod'
import { FEATURED_TOKEN, NETWORK_NAME, cg, loadToken, loadWalletInToken, networkOf, symbolOf, tradeWindow, useAsync, walletFeed, type FeedItem, type WalletInToken } from '../../lib/data'
import { loc, t, tp } from '../../lib/i18n'
import { safeOpen, txUrl } from '../../lib/links'
import { useProfile } from '../../lib/profile'
import type { TokenReport } from '../../lib/types'
import { C, F, S, TS } from '../../theme'
import { dexName } from '../../components/TokenPeriod'

const isWallet = (v: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)
const B0 = '#B5651D'

export default function Pistas() {
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ token?: string; wallet?: string }>()
  const [mode, setMode] = useState<'token' | 'wallet'>(params.wallet ? 'wallet' : 'token')
  useEffect(() => {
    if (params.wallet) setMode('wallet')
    else if (params.token) setMode('token')
  }, [params.token, params.wallet])

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <SectionScroll contentContainerStyle={{ paddingTop: S.s, paddingHorizontal: S.xl - 4, paddingBottom: S.xl }} keyboardShouldPersistTaps="handled">
        <Cover name="investigar" top={S.xs} />
        <Text style={{ fontFamily: F.serif, fontSize: TS.h1, color: C.ink, letterSpacing: -0.5 }}>{t('Siga o dinheiro')}</Text>
        <View style={{ flexDirection: 'row', marginTop: S.s, borderWidth: 1, borderColor: C.ink, borderRadius: 14, overflow: 'hidden' }} accessibilityRole="tablist">
          {(['token', 'wallet'] as const).map((m) => {
            const on = m === mode
            return (
              <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, paddingVertical: S.s + 2, alignItems: 'center', backgroundColor: on ? C.ink : 'transparent' }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: on ? C.paper : C.ink }}>{m === 'token' ? t('Um token') : t('Uma carteira')}</Text>
              </Pressable>
            )
          })}
        </View>
        {mode === 'token' ? <TokenMode initial={params.token} /> : <WalletMode initial={params.wallet} />}
      </SectionScroll>
    </View>
  )
}

/* ───────────── Seguir um token: quem entrou, quem saiu ───────────── */

function TokenMode({ initial }: { initial?: string }) {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const [token, setToken] = useState(initial || FEATURED_TOKEN)
  const [picking, setPicking] = useState(false)
  useEffect(() => {
    if (initial) setToken(initial)
  }, [initial])
  const rep = useAsync(() => loadToken(token), [token])
  const r = rep.data
  const dev = r?.info?.developer_address
  const b0 = r ? block0(r.curveTrades, dev) : null
  const [days, setDays] = useState<number>(7)
  // Os negócios lidos, sem buracos; se não cobrem o período inteiro, a tela diz quantas horas cobrem.
  const win = r ? tradeWindow(r, days) : { trades: [], covers: false, spanH: null, oldest: null }
  const inWindow = win.trades
  const oldest = win.oldest
  const covers = win.covers
  const f = r ? flow(inWindow, dev, b0?.buyers ?? []) : null
  const dsell = r ? devSellAfterGraduation(devMoves(r.devTrades, token), r.info?.launchpad_details?.completed_at ?? undefined) : null
  const col = { dev: C.red, b0: B0, other: '#9C9483' } as const
  const isPump = token.endsWith('pump') || !!r?.info?.launchpad_details
  const spanH = win.spanH
  const scope = covers
    ? t('COMPRAS E VENDAS DOS ÚLTIMOS {d} DIAS', { d: days })
    : oldest
      ? t('COMPRAS E VENDAS DESDE {w}: A COINGECKO SÓ DÁ O DETALHE DE CADA NEGÓCIO DAS ÚLTIMAS HORAS. O VOLUME DO PERÍODO INTEIRO ESTÁ NO GRÁFICO ACIMA.', { w: when(new Date(oldest).toISOString()) })
      : t('SEM NEGÓCIOS DETALHADOS NO PERÍODO')

  return (
    <>
      <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={t('Trocar token')}
        style={{ marginTop: S.m, flexDirection: 'row', alignItems: 'center', gap: S.s, borderWidth: 1, borderColor: C.ink, borderRadius: 14, paddingHorizontal: S.m, paddingVertical: S.s + 2, backgroundColor: C.card }}>
        {r?.info ? <TokenIcon uri={r.info.image_url} label={r.info.symbol} size={30} /> : <Text style={{ fontSize: 16, color: C.ink }}>⌕</Text>}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>
            {r?.info?.symbol ?? '…'}
            {isPump ? '  ' : ''}
            {isPump ? <Text style={{ fontFamily: F.monoBold, fontSize: 10, color: C.purple }}>PUMP.FUN</Text> : null}
          </Text>
          <Mono size={TS.label}>{token === FEATURED_TOKEN ? t('TOKEN DO DIA') + ' · ' : ''}{short(token)}</Mono>
        </View>
        {r?.info ? <Star address={token} symbol={r.info.symbol} name={r.info.name} size={22} /> : null}
        <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t('Trocar')} ▾</Text>
      </Pressable>

      {rep.loading ? (
        <Loading style={{ marginTop: S.l }} lines={[t('LENDO AS NEGOCIAÇÕES DO TOKEN…'), t('Seguindo o rastro…'), t('Juntando as pistas…')]} />
      ) : null}
      {rep.error ? <Body color={C.red} style={{ marginTop: S.l }}>{rep.error}</Body> : null}
      {rep.error && isAddress(token) ? (
        <Pressable onPress={() => router.push({ pathname: '/pistas', params: { wallet: token } })} accessibilityRole="button" style={{ paddingVertical: S.s }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: C.ink, textDecorationLine: 'underline' }}>{t('É uma carteira? Seguir {a} ›', { a: short(token) })}</Text>
        </Pressable>
      ) : null}

      {f && r ? (
        <>
          {/* 1. O veredito: o quadro do caso no período escolhido. */}
          <Anchor id="verdict" label={t('Veredito')} sub={t('Veredito do caso e os sinais que pesam')} />
          <Periods days={days} onPick={setDays} age={r ? ageDaysOf(r) : null} />
          <Summary r={r} days={days} trades={inWindow} spanH={spanH} token={token} onInvestigate={(wallets, title) => router.push({ pathname: '/investigar', params: { token, title, wallets: wallets.join(',') } })} />
          {r && isStable(r) ? <><Anchor id="stable" label={t('Stablecoin')} sub={t('Paridade, oferta, saída e quem segura')} /><StablePage r={r} token={token} /></> : null}
          {/* 2. A história, com prova. */}
          <View style={{ marginTop: S.l }} />
          <Anchor id="story" label={t('História')} sub={t('A trilha do token contada em capítulos')} />
          <Sheet><Chronicle r={r} token={token} /></Sheet>
          {/* 3. O preço e os números. */}
          <Anchor id="price" label={t('Preço')} sub={t('Gráfico, indicadores e simuladores')} />
          <Quote r={r} token={token} />
          <Anchor id="conv" label={t('Conversor')} sub={t('Token em qualquer moeda e quanto você recebe')} />
          <Converter symbol={r.info?.symbol ?? ''} price={r.market?.price || r.coin?.price || 0} reserveUsd={Math.max(0, ...r.pools.map((p) => p.reserveUsd))} />
          {/* 4. A comunidade fica aberta: é onde cada pessoa ajuda a próxima. */}
          {/* 5. O resto, recolhido. */}
          <Fold anchor={t('Projeto')} title={t('Projeto e contrato')} hint={t('SITE, WHITEPAPER, REDES · QUEM PODE CRIAR OU CONGELAR · OFERTA')}>
            <Project r={r} />
            <Anatomy r={r} />
          </Fold>
          <Fold anchor={t('Notícias')} title={t('Notícias')} hint={t('O QUE SAIU NO PERÍODO E COMO O PREÇO REAGIU')}>
            <News r={r} days={days} />
          </Fold>
          <Fold anchor={t('Dinheiro')} title={t('O dinheiro no período')} hint={t('DESEMPENHO, QUEM COMPROU E QUEM VENDEU')}>
            <PeriodCard r={r} days={days} />
            <FlowReading
              trades={inWindow}
              liquidity={(r.pools ?? []).reduce((s2, p) => s2 + p.reserveUsd, 0)}
              scope={scope}
              spanH={spanH}
              onInvestigate={(wallets, title) => router.push({ pathname: '/investigar', params: { token, title, wallets: wallets.join(',') } })}
            />
            {/* O desenho por papel só aparece quando o criador ou o bloco 0 aparecem no fluxo. */}
            {f.groups.some((g) => g.kind !== 'other' && g.inUsd + g.outUsd > 0) ? (
              <View style={{ marginTop: S.m, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingVertical: 6, alignItems: 'center' }}>
                <Mono size={TS.label} color={C.ink} bold>{t('POR PAPEL: CRIADOR, BLOCO 0 E DEMAIS')}</Mono>
                <Sankey ins={f.groups.map((g) => ({ name: g.name, usd: g.inUsd, color: col[g.kind] }))} outs={f.groups.map((g) => ({ name: g.name, usd: g.outUsd, color: col[g.kind] }))} />
              </View>
            ) : null}

          </Fold>
          <Fold anchor={t('Quem é quem')} title={t('Quem é quem')} hint={t('CRIADOR, BLOCO 0, MAIORES CARTEIRAS')}>
            <SectionHead title={t('QUEM É QUEM')} />
            {dev ? (
              <Who
                tag={t('CRIADOR')}
                color={C.red}
                name={short(dev)}
                act={dsell ? t('vendeu {n}s depois de graduar', { n: dsell.seconds }) : t('criou o token')}
                amt={dsell ? '−' + usd(dsell.usd, 2) : ''}
              />
            ) : (
              <Body color={C.mute}>{t('A CoinGecko não informa o criador deste token.')}</Body>
            )}
            {b0 ? (
              <Who
                tag={t('BLOCO 0')}
                color={B0}
                name={tp(b0.buyers.length, '{n} carteira', '{n} carteiras')}
                act={b0.buyers.length === 1 ? t('comprou no bloco do lançamento') : t('compraram no bloco do lançamento')}
                amt={usd(b0.totalUsd, 0)}
                neutral
              />
            ) : null}
            {b0 ? (
              <Who
                tag={t('SAÍRAM')}
                color={C.mute}
                name={t('{a} de {b}', { a: b0.soldLater, b: b0.buyers.length })}
                act={b0.soldLater === 1 ? t('do bloco 0 já vendeu') : t('do bloco 0 já venderam')}
                amt=""
              />
            ) : null}

            {dev || b0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.m }}>
                {dsell ? <Explain term="graduar" /> : null}
                {b0 ? <Explain term="bloco0" /> : null}
              </View>
            ) : null}
            {b0 ? (
              <View style={{ marginTop: S.m }}>
                <Note>
                  <Text style={{ fontFamily: F.sansSemi }}>{t('Nota do Paper Trail:')} </Text>
                  {b0.buyers.length === 1
                    ? b0.soldLater
                      ? t('quem comprou primeiro já saiu.')
                      : t('quem comprou primeiro ainda segura.')
                    : b0.soldLater >= b0.buyers.length / 2
                      ? t('a maioria de quem entrou primeiro já saiu. Quem comprou depois está segurando o resto.')
                      : t('a maioria de quem entrou primeiro ainda segura.')}
                </Note>
              </View>
            ) : null}

            <Holders r={r} dev={dev} onPick={(w) => router.push({ pathname: '/investigar', params: { token, title: t('Carteira entre as maiores'), wallets: w } })} />
            {r.holders.length > 1 ? (
              <Pressable onPress={() => router.push({ pathname: '/investigar', params: { token, title: t('As 10 maiores carteiras'), wallets: r.holders.slice(0, 10).map((h) => h.address).join(',') } })} style={{ marginTop: S.s, alignSelf: 'flex-start' }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t('Investigar as 10 maiores')} ›</Text>
              </Pressable>
            ) : null}
            <Story r={r} />

            <WalletLookup token={token} report={r} dev={dev} b0={b0?.buyers ?? []} />

          </Fold>
          {r.info ? (
            <Fold anchor={t('Anotações')} title={t('Minhas anotações')} hint={t('SÓ VOCÊ VÊ')}>
              <TokenNote address={token} symbol={r.info.symbol} name={r.info.name} />
            </Fold>
          ) : null}

          <Pressable onPress={() => router.push({ pathname: '/token/[addr]', params: { addr: token } })} style={{ marginTop: S.l, alignSelf: 'flex-start' }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t('Abrir ficha completa do {s}', { s: r.info?.symbol ?? '' })} ›</Text>
          </Pressable>
        </>
      ) : null}
      <Foot>{t('DADOS: COINGECKO · RÓTULOS (CRIADOR, BLOCO 0) SÃO CALCULADOS PELO PAPER TRAIL A PARTIR DO COMPORTAMENTO, NÃO IDENTIFICAM PESSOAS')}</Foot>

      <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: C.paper, paddingTop: insets.top + S.s, paddingHorizontal: S.xl - 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 44 }}>
            <Text style={{ fontFamily: F.serif, fontSize: TS.h2, color: C.ink }}>{t('Seguir qual token?')}</Text>
            <Pressable onPress={() => setPicking(false)} accessibilityLabel={t('Fechar')} hitSlop={10}>
              <Text style={{ fontSize: 26, color: C.ink }}>×</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ marginTop: S.s }}>
            <TokenSearch
              autoFocus
              onPick={(a) => {
                setToken(a)
                setPicking(false)
              }}
            >
              <Body size={TS.small} color={C.mute} style={{ marginTop: S.m }}>
                {t('Tokens da pump.fun ainda na curva mostram o lançamento inteiro (criador e bloco 0). Todos mostram volume e preço de 3, 7, 16 ou 30 dias, as maiores carteiras e a história do token.')}
              </Body>
            </TokenSearch>
          </ScrollView>
        </View>
      </Modal>
    </>
  )
}

function WalletLookup({ token, report, dev, b0 }: { token: string; report: TokenReport; dev?: string | null; b0: string[] }) {
  const router = useRouter()
  const { follow, profile } = useProfile()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<WalletInToken | null>(null)
  const [err, setErr] = useState('')
  const text = q.trim()
  const go = async () => {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text)) return setErr(t('Cole um endereço de carteira da Solana.'))
    setErr('')
    setBusy(true)
    try {
      setRes(await loadWalletInToken(text, token, report))
    } catch {
      setErr(t('Não consegui ler essa carteira agora.'))
    } finally {
      setBusy(false)
    }
  }
  const role = res ? (res.wallet === dev ? 'dev' : b0.includes(res.wallet) ? 'b0' : null) : null
  const n = (x: any) => parseFloat(x ?? '0') || 0
  const bought = res ? (res.stat ? n(res.stat.total_buy_usd) : res.trades.filter((x) => x[2] === 'buy').reduce((s, x) => s + x[3], 0)) : 0
  const sold = res ? (res.stat ? n(res.stat.total_sell_usd) : res.trades.filter((x) => x[2] === 'sell').reduce((s, x) => s + x[3], 0)) : 0
  const result = res?.stat ? n(res.stat.realized_pnl_usd) + n(res.stat.unrealized_pnl_usd) : null
  const following = !!res && profile.follows.some((f) => f.address === res.wallet)

  return (
    <View style={{ marginTop: S.xl }}>
      <SectionHead title={t('PROCURAR UMA CARTEIRA NESTE TOKEN')} />
      <Body size={TS.small} color={C.mute}>{t('Cole o endereço de uma carteira para ver o que ela fez aqui.')}</Body>
      <View style={{ flexDirection: 'row', gap: S.s, marginTop: S.s }}>
        <TextInput
          value={q}
          onChangeText={(v) => {
            setQ(pasted(v).slice(0, 64))
            setRes(null)
          }}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
          placeholder={t('Endereço da carteira')}
          placeholderTextColor={C.mute}
          onSubmitEditing={go}
          accessibilityLabel={t('Endereço da carteira')}
          style={{ flex: 1, borderWidth: 1, borderColor: C.ink, borderRadius: 14, paddingHorizontal: S.m, paddingVertical: S.s + 2, fontFamily: F.mono, fontSize: 12.5, color: C.ink, backgroundColor: C.card }}
        />
        <Pressable onPress={go} accessibilityRole="button" style={{ paddingHorizontal: S.l, justifyContent: 'center', borderRadius: 14, backgroundColor: C.ink }}>
          {busy ? <ActivityIndicator color={C.paper} /> : <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.paper }}>{t('Ver')}</Text>}
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: S.s, marginTop: S.s, flexWrap: 'wrap' }}>
        {dev ? <Chip label={t('Criador')} onPress={() => { setQ(dev); setRes(null) }} /> : null}
        {b0.length > 1 ? <Chip label={t('Investigar o bloco 0 ({n})', { n: b0.length })} onPress={() => router.push({ pathname: '/investigar', params: { token, title: t('Quem comprou no bloco do lançamento'), wallets: b0.join(',') } })} /> : null}
        {b0.slice(0, 3).map((w, i) => (
          <Chip key={w} label={`${t('Bloco 0')} #${i + 1}`} onPress={() => { setQ(w); setRes(null) }} />
        ))}
      </View>
      {err ? <Body color={C.red} style={{ marginTop: S.s }}>{err}</Body> : null}

      {res ? (
        <Card style={{ marginTop: S.m }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, flexWrap: 'wrap' }}>
            <Mono size={TS.label} color={C.ink} bold>{short(res.wallet)}</Mono>
            <MyLabel address={res.wallet} />
            {role ? <Tag text={role === 'dev' ? t('CRIADOR') : t('BLOCO 0')} color={role === 'dev' ? C.red : B0} /> : null}
            {res.holder ? <Tag text={t('#{r} MAIORES · {p}%', { r: res.holder.rank, p: parseFloat(res.holder.percentage).toLocaleString(loc(), { maximumFractionDigits: 2 }) })} color={C.ink} /> : null}
          </View>
          {res.trades.length === 0 && !res.stat ? (
            <Body style={{ marginTop: S.s }}>{t('Não encontrei negociações desta carteira neste token no período disponível.')}</Body>
          ) : (
            <>
              <View style={{ flexDirection: 'row', marginTop: S.m, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
                <Mini label={t('COMPROU')} value={usdShort(bought)} />
                <Mini label={t('VENDEU')} value={usdShort(sold)} />
                <Mini label={t('RESULTADO')} value={result == null ? '—' : (result < 0 ? '−' : '+') + usdShort(Math.abs(result))} color={result == null ? C.ink : result >= 0 ? C.green : C.red} />
              </View>
              {res.trades.slice(-6).map((x, i) => (
                <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: S.s, borderBottomWidth: i === Math.min(5, res.trades.length - 1) ? 0 : 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
                  <Mono size={TS.label}>{when(x[1]).toUpperCase()}</Mono>
                  <Text style={{ fontFamily: F.monoBold, fontSize: 12.5, color: x[2] === 'buy' ? C.ink : C.gold }}>
                    {x[2] === 'buy' ? t('COMPRA') : t('VENDA')} {usd(x[3], x[3] < 100 ? 2 : 0)}
                  </Text>
                </View>
              ))}
              {res.trades.length > 6 ? <Mono size={9.5} style={{ marginTop: S.xs }}>{t('ÚLTIMAS 6 DE {n} NEGOCIAÇÕES', { n: res.trades.length })}</Mono> : null}
            </>
          )}
          <Pressable
            onPress={() => {
              follow(res.wallet, role === 'dev' ? t('Criador') : '')
              router.setParams({ wallet: res.wallet })
            }}
            style={{ marginTop: S.m, alignSelf: 'flex-start' }}
          >
            <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{following ? t('Ver ao vivo') : t('Seguir esta carteira ao vivo')} ›</Text>
          </Pressable>
          <NoteText address={res.wallet} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: S.xs }}>
            <NoteLink address={res.wallet} />
          </View>
        </Card>
      ) : null}
    </View>
  )
}

/* ───────────── Seguir uma carteira: o que ela faz, quase ao vivo ───────────── */

const REFRESH_S = 30

function ago(ts: string) {
  const s = Math.max(0, (Date.now() - Date.parse(ts)) / 1000)
  if (s < 60) return t('agora')
  if (s < 3600) return t('há {n} min', { n: Math.floor(s / 60) })
  if (s < 86400) return t('há {n} h', { n: Math.floor(s / 3600) })
  return t('há {n} d', { n: Math.floor(s / 86400) })
}

function WalletMode({ initial }: { initial?: string }) {
  const { profile, follow, unfollow } = useProfile()
  const [sel, setSel] = useState<string | undefined>(initial ?? profile.follows[0]?.address)
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    if (initial) setSel(initial)
  }, [initial])

  const [isToken, setIsToken] = useState<{ a: string; s: string } | null>(null)
  const router = useRouter()
  const add = async () => {
    const a = q.trim()
    setIsToken(null)
    if (!isWallet(a)) return setErr(t('Endereço inválido. Cole um endereço de carteira da Solana.'))
    setErr('')
    // Quem cola o endereço de um token aqui quer, na verdade, o token: avisa em vez de seguir uma "carteira" vazia.
    const tok = await cg<any>(`/onchain/networks/solana/tokens/${a}/info`).catch(() => null)
    const sym = tok?.data?.attributes?.symbol
    if (sym) return setIsToken({ a, s: String(sym) })
    follow(a)
    setSel(a)
    setQ('')
  }

  return (
    <>
      <Body style={{ marginTop: S.m }}>{t('Siga qualquer carteira e veja cada troca que ela faz, quase ao vivo.')}</Body>
      <View style={{ flexDirection: 'row', gap: S.s, marginTop: S.s }}>
        <TextInput
          value={q}
          onChangeText={(v) => {
            setQ(pasted(v).slice(0, 64))
            setErr('')
          }}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
          placeholder={t('Endereço da carteira')}
          placeholderTextColor={C.mute}
          onSubmitEditing={add}
          style={{ flex: 1, borderWidth: 1, borderColor: C.ink, borderRadius: 14, paddingHorizontal: S.m, paddingVertical: S.s + 2, fontFamily: F.mono, fontSize: 12.5, color: C.ink, backgroundColor: C.card }}
        />
        <Pressable onPress={add} accessibilityRole="button" style={{ paddingHorizontal: S.l, justifyContent: 'center', borderRadius: 14, backgroundColor: C.ink }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.paper }}>{t('Seguir')}</Text>
        </Pressable>
      </View>
      {err ? <Body color={C.red} style={{ marginTop: S.xs }}>{err}</Body> : null}
      {isToken ? (
        <Pressable onPress={() => router.push({ pathname: '/pistas', params: { token: isToken.a } })} accessibilityRole="button" style={{ paddingVertical: S.s }}>
          <Body color={C.red}>{t('Este endereço é do token {s}, não de uma carteira.', { s: tick(isToken.s) })}</Body>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: C.ink, textDecorationLine: 'underline', marginTop: 2 }}>{t('Abrir o token ›')}</Text>
        </Pressable>
      ) : null}

      {profile.follows.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: S.m, marginHorizontal: -(S.xl - 4) }} contentContainerStyle={{ paddingHorizontal: S.xl - 4, gap: S.s }}>
          {profile.follows.map((f) => {
            const on = f.address === sel
            return (
              <Pressable key={f.address} onPress={() => setSel(f.address)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={{ paddingHorizontal: S.m, paddingVertical: S.s - 2, borderRadius: 12, borderWidth: 1, borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent' }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: on ? C.paper : C.ink }}>{profile.notes?.[f.address]?.label || f.label || short(f.address)}</Text>
                <Text style={{ fontFamily: F.mono, fontSize: 10, color: on ? C.paper : C.mute }}>{NETWORK_NAME[networkOf(f.address)]}</Text>
              </Pressable>
            )
          })}
        </ScrollView>
      ) : (
        <Body size={TS.small} color={C.mute} style={{ marginTop: S.m }}>
          {t('Dica: em "Um token", procure o criador ou alguém do bloco 0 e toque em "Seguir esta carteira ao vivo".')}
        </Body>
      )}

      {sel ? (
        <Live
          key={sel}
          address={sel}
          followed={profile.follows.some((f) => f.address === sel)}
          onUnfollow={() => {
            unfollow(sel)
            setSel(profile.follows.find((f) => f.address !== sel)?.address)
          }}
        />
      ) : null}
      <Foot>{t('DADOS: COINGECKO (NEGOCIAÇÕES DOS ÚLTIMOS DIAS) · ATUALIZA A CADA 30 S ENQUANTO A TELA ESTÁ ABERTA')}</Foot>
    </>
  )
}

function Live({ address, followed, onUnfollow }: { address: string; followed: boolean; onUnfollow: () => void }) {
  const net = networkOf(address)
  const [items, setItems] = useState<FeedItem[] | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const [at, setAt] = useState<Date | null>(null)
  const [err, setErr] = useState('')
  const seen = useRef<Set<string> | null>(null)

  const load = useCallback(async () => {
    try {
      const list = await walletFeed(address)
      const prev = seen.current
      setFresh(prev ? new Set(list.filter((i) => !prev.has(i.id)).map((i) => i.id)) : new Set())
      seen.current = new Set(list.map((i) => i.id))
      setItems(list)
      setAt(new Date())
      setErr('')
    } catch {
      setErr(t('Não consegui ler essa carteira agora.'))
    }
  }, [address])

  // Atualiza só enquanto a tela está aberta: economiza bateria e chamadas à API.
  useFocusEffect(
    useCallback(() => {
      load()
      const id = setInterval(load, REFRESH_S * 1000)
      return () => clearInterval(id)
    }, [load]),
  )

  // Imersão nos dados: resumo, atividade por dia e tokens mais negociados.
  const list = items ?? []
  const total = list.reduce((s, i) => s + i.usd, 0)
  const days: { key: string; usd: number; n: number }[] = []
  for (let d = 6; d >= 0; d--) {
    const key = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10)
    const day = list.filter((i) => i.ts.slice(0, 10) === key)
    days.push({ key, usd: day.reduce((s, i) => s + i.usd, 0), n: day.length })
  }
  const maxDay = Math.max(...days.map((d) => d.usd), 1)
  const byToken = new Map<string, number>()
  for (const i of list) for (const a of [i.tokenIn, i.tokenOut]) byToken.set(a, (byToken.get(a) ?? 0) + i.usd)
  const topTokens = [...byToken.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const maxTok = Math.max(...topTokens.map((x) => x[1]), 1)

  return (
    <View style={{ marginTop: S.l }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
        <View style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: err ? C.mute : C.red }} />
        <Mono size={TS.label} color={C.ink} bold style={{ letterSpacing: 1 }}>
          {err ? t('SEM CONEXÃO') : t('AO VIVO')} · {NETWORK_NAME[net].toUpperCase()} · {short(address)}
        </Mono>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: S.m, marginTop: 2 }}>
        <MyLabel address={address} />
        {net === 'solana' ? <NoteLink address={address} /> : null}
      </View>
      <NoteText address={address} />
      <Fine>
        {at ? t('atualizado às {h} · próxima em {s} s', { h: at.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }), s: REFRESH_S }) : t('lendo…')}
      </Fine>

      {!items ? (
        <Loading />
      ) : list.length === 0 ? (
        <Body style={{ marginTop: S.m }}>{t('Nenhuma troca desta carteira nos últimos dias. Quando ela negociar, aparece aqui.')}</Body>
      ) : (
        <>
          {/* Resumo */}
          <View style={{ flexDirection: 'row', marginTop: S.m, borderTopWidth: 2, borderBottomWidth: 2, borderColor: C.ink }}>
            <Mini label={`${t('MOVIMENTOU')}`} value={usdShort(total)} />
            <Mini label={`${t('TROCAS')}`} value={list.length.toLocaleString(loc())} />
            <Mini label={`${t('ÚLTIMA')}`} value={ago(list[0].ts)} />
          </View>

          {/* Atividade por dia */}
          <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.l, letterSpacing: 1 }}>{t('ATIVIDADE NOS ÚLTIMOS 7 DIAS')}</Mono>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 70, marginTop: S.s }} accessibilityLabel={t('Volume por dia')}>
            {days.map((d) => (
              <View key={d.key} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                <View style={{ width: '100%', height: Math.max(2, (d.usd / maxDay) * 54), backgroundColor: d.n ? C.ink : C.line }} />
                <Mono size={8.5}>{new Date(d.key + 'T12:00:00Z').toLocaleDateString(loc(), { weekday: 'narrow' })}</Mono>
              </View>
            ))}
          </View>

          {/* Tokens mais negociados */}
          <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.l, letterSpacing: 1 }}>{t('ONDE O DINHEIRO GIROU')}</Mono>
          {topTokens.map(([a, v]) => (
            <View key={a} style={{ marginTop: S.s }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: C.ink }}>{symbolOf(net, a)}</Text>
                <Mono size={11} color={C.ink}>{usdShort(v)}</Mono>
              </View>
              <View style={{ height: 5, marginTop: 3, width: `${(v / maxTok) * 100}%`, backgroundColor: C.green }} />
            </View>
          ))}

          {/* Feed */}
          <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.l, letterSpacing: 1 }}>{t('TROCAS, DA MAIS NOVA PARA A MAIS ANTIGA')}</Mono>
          {list.slice(0, 25).map((i) => {
            const isNew = fresh.has(i.id)
            return (
              <Pressable key={i.id} onPress={() => safeOpen(txUrl(net, i.tx))} accessibilityRole="link"
                style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: S.s + 2, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed', backgroundColor: isNew ? C.hl : 'transparent' }}>
                <View style={{ width: 58 }}>
                  <Mono size={TS.label} color={C.ink}>{ago(i.ts)}</Mono>
                  {isNew ? <Mono size={8.5} color={C.red} bold>{t('NOVO')}</Mono> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.ink }}>
                    {qty(i.amountIn)} <Text style={{ fontFamily: F.sansSemi }}>{symbolOf(net, i.tokenIn)}</Text> → {qty(i.amountOut)} <Text style={{ fontFamily: F.sansSemi }}>{symbolOf(net, i.tokenOut)}</Text>
                  </Text>
                  <Mono size={9.5}>{dexName(i.dex).toUpperCase()}</Mono>
                </View>
                <Text style={{ fontFamily: F.monoBold, fontSize: 12.5, color: C.ink }}>{usd(i.usd, i.usd < 100 ? 2 : 0)}</Text>
                <Text style={{ fontSize: 16, color: C.mute }}>↗</Text>
              </Pressable>
            )
          })}
        </>
      )}
      {err ? <Body color={C.red} style={{ marginTop: S.s }}>{err}</Body> : null}
      {followed ? (
        <Pressable onPress={onUnfollow} style={{ marginTop: S.m, alignSelf: 'flex-start' }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, textDecorationLine: 'underline' }}>{t('Deixar de seguir')}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ borderWidth: 1, borderColor: C.ink, borderRadius: 999, paddingHorizontal: S.m, paddingVertical: 4 }}>
      <Text style={{ fontFamily: F.sansMed, fontSize: 12, color: C.ink }}>{label}</Text>
    </Pressable>
  )
}

function Mini({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flex: 1, paddingVertical: S.s, paddingHorizontal: 4 }}>
      <Mono size={9}>{label}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: 17, color: color ?? C.ink }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  )
}

function Who({ tag, color, name, act, amt, neutral }: { tag: string; color: string; name: string; act: string; amt: string; neutral?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
      <View style={{ width: 72 }}>
        <Tag text={tag} color={color} />
      </View>
      <Text style={{ flex: 1, fontFamily: F.sans, fontSize: 13, color: C.mute }}>
        <Text style={{ fontFamily: F.sansSemi, color: C.ink }}>{name} </Text>
        {act}
      </Text>
      {amt ? <Text style={{ fontFamily: F.monoBold, fontSize: 13, color: neutral ? C.ink : C.red }}>{amt}</Text> : null}
    </View>
  )
}
