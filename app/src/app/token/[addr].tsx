import { Star } from '../../components/Star'
import { Loading } from '../../components/Loading'
import { Anchor, SectionScroll } from '../../components/Sections'
import { TokenIcon } from '../../components/TokenIcon'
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
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Sheet, Tap as Pressable } from '../../components/ui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Body, Button, Card, Foot, Link, Mono, SectionHead, Stamp, Tag } from '../../components/ui'
import { Holders, PeriodCard, Periods } from '../../components/TokenPeriod'
import { block0, concentration, devMoves, devSellAfterGraduation, exitValueUsd, pct, short, usd, usdShort } from '../../lib/analysis'
import { loadToken, tradeWindow, useAsync } from '../../lib/data'
import { C, F, S } from '../../theme'
import { loc, t, tp } from '../../lib/i18n'

export default function Ficha() {
  const { addr } = useLocalSearchParams<{ addr: string }>()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const rep = useAsync(() => loadToken(addr), [addr])
  const r = rep.data
  const info = r?.info
  const isPump = addr.endsWith('pump')
  const lpRaw = info?.launchpad_details
  // A CoinGecko às vezes manda os dados da curva vazios (sem porcentagem e sem graduação): aí não há curva para mostrar.
  const lp = lpRaw && (lpRaw.completed || typeof lpRaw.graduation_percentage === 'number') ? lpRaw : null
  const swap = r ? [...r.pools].filter((p) => p.dex === 'pumpswap').sort((a, b) => b.reserveUsd - a.reserveUsd)[0] : undefined
  const bestPool = r ? [...r.pools].sort((a, b) => b.reserveUsd - a.reserveUsd)[0] : undefined
  const b0 = r ? block0(r.curveTrades, info?.developer_address) : null
  const moves = r ? devMoves(r.devTrades, addr) : []
  const dsell = devSellAfterGraduation(moves, lp?.completed_at)
  const conc = r ? concentration(r.holders, r.pools) : null
  const [days, setDays] = useState(7)
  const poolSet = new Set((r?.pools ?? []).map((p) => p.address))
  const realTop = (r?.holders ?? []).filter((h) => h.label !== 'LP' && !poolSet.has(h.address)).slice(0, 10).map((h) => h.address)
  const investigate = (title: string, wallets: string[]) =>
    router.push({ pathname: '/investigar', params: { token: addr, title, wallets: wallets.join(',') } })

  const clues: { title: string; fact: string; why: string; wallets: string[] }[] = []
  if (b0 && b0.buyers.length > 1)
    clues.push({
      title: t('{n} carteiras compraram no mesmo bloco do lançamento', { n: b0.buyers.length }),
      fact:
        t('Juntas pagaram {v}', { v: usd(b0.totalUsd, 0) }) +
        (b0.devJoined ? t(', e o criador está entre elas') : '') +
        '. ' +
        t('{a} de {b} já venderam.', { a: b0.soldLater, b: b0.buyers.length }),
      why: t('compras coordenadas costumam vender juntas.'),
      wallets: b0.buyers,
    })
  if (dsell)
    clues.push({
      title: t('O criador vendeu {n} segundos depois de graduar', { n: dsell.seconds }),
      fact: t('Venda de {v} na PumpSwap. Ele ainda segura {p} do token.', { v: usd(dsell.usd, 2), p: pct(parseFloat(info?.developer_holding_percentage ?? '0') / 100, 1) }),
      why: t('vender logo após a graduação é um sinal clássico de saída do criador.'),
      wallets: info?.developer_address ? [info.developer_address] : [],
    })
  if (conc && conc.lpCount > 0 && conc.withLp - conc.withoutLp > 5)
    clues.push({
      title: t('"Top 10 com {p}%" engana', { p: conc.withLp.toFixed(0) }),
      fact: t('Tirando a pool de liquidez, as 10 maiores carteiras têm {p}%.', { p: conc.withoutLp.toLocaleString(loc(), { maximumFractionDigits: 1 }) }),
      why: conc.withoutLp < 20 ? t('a concentração real é baixa: isso joga a favor.') : t('mesmo sem a pool, a concentração é alta.'),
      wallets: realTop,
    })

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <SectionScroll contentContainerStyle={{ paddingTop: 4, paddingHorizontal: 20, paddingBottom: 30 }}>
        <Pressable onPress={() => router.back()} accessibilityLabel={t("Voltar")} style={{ height: 40, justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>‹ {t('Voltar')}</Text>
        </Pressable>
        {rep.loading ? <Loading style={{ marginTop: 40 }} /> : null}
        {rep.error ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ fontFamily: F.serif, fontSize: 26, color: C.ink }}>{t("Sem retrato deste token")}</Text>
            <Body style={{ marginTop: 8 }}>{rep.error}</Body>
          </View>
        ) : null}
        {info ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TokenIcon uri={info.image_url} label={info.symbol} size={34} />
                  <Text style={{ fontFamily: F.serif, fontSize: 36, color: C.ink, letterSpacing: -0.6 }}>{info.symbol}</Text>
                  {isPump ? <Tag text="PUMP.FUN" color={C.purple} /> : null}
                </View>
                <Mono size={11} style={{ marginTop: 4 }}>{short(addr)} · {info.name}</Mono>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Star address={addr} symbol={info.symbol} name={info.name} />
                {clues.length ? <Stamp text={tp(clues.length, '{n} PISTA', '{n} PISTAS')} /> : null}
              </View>
            </View>

            {lp ? (
              <Card style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Body size={12} color={C.ink}>{t("Curva da pump.fun")}</Body>
                  <Mono size={11} color={lp.completed ? C.green : C.ink} bold>{lp.completed ? '100% · ' + t('graduou') : `${(lp.graduation_percentage ?? 0).toFixed(0)}%`}</Mono>
                </View>
                <View style={{ height: 6, borderRadius: 999, backgroundColor: '#E4DCCD', marginTop: 6 }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: C.ink, width: `${Math.min(100, lp.graduation_percentage ?? 0)}%` }} />
                </View>
                <Explain term={lp.completed ? 'graduar' : 'curva'} />
                <Mono size={10.5} style={{ marginTop: 6 }}>
                  {lp.completed_at ? t('GRADUOU {d} → PUMPSWAP', { d: new Date(lp.completed_at).toLocaleString(loc(), { dateStyle: 'short', timeStyle: 'short' }).toUpperCase() }) : t('AINDA NA CURVA')}
                </Mono>
              </Card>
            ) : null}

            {bestPool ? (
              <Body style={{ marginTop: 12 }}>
                {t('Liquidez da maior pool:')} <Text style={{ fontFamily: F.monoBold }}>{usdShort(bestPool.reserveUsd)}</Text>. {t('Vender {v} agora custa', { v: usd(100, 0) })}{' '}
                <Text style={{ fontFamily: F.monoBold, backgroundColor: C.hl }}>{(() => { const c = 1 - exitValueUsd(100, bestPool.reserveUsd) / 100; return c < 0.001 ? t('menos de 0,1%') : pct(c, 1) })()}</Text> {t('do valor')}
                {info.holders?.count ? ' · ' + tp(info.holders.count, '{n} carteira', '{n} carteiras') : ''}.
              </Body>
            ) : null}

            {/* 1. O veredito do período. 2. A história. 3. Preço. 4. Comunidade. O resto recolhido. */}
            <Anchor id="verdict" label={t('Veredito')} sub={t('Veredito do caso e os sinais que pesam')} />
            <Periods days={days} onPick={setDays} age={r ? ageDaysOf(r) : null} />
            {r ? <Summary r={r} days={days} trades={tradeWindow(r, days).trades} spanH={tradeWindow(r, days).spanH} token={addr} onInvestigate={(wallets, title) => router.push({ pathname: '/investigar', params: { token: addr, title, wallets: wallets.join(',') } })} /> : null}
            {r && isStable(r) ? <><Anchor id="stable" label={t('Stablecoin')} sub={t('Paridade, oferta, saída e quem segura')} /><StablePage r={r} token={addr} /></> : null}
            {r ? <View style={{ marginTop: S.l }} /> : null}
            <Anchor id="story" label={t('História')} sub={t('A trilha do token contada em capítulos')} />
            {r ? <Sheet><Chronicle r={r} token={addr} /></Sheet> : null}
            <Anchor id="price" label={t('Preço')} sub={t('Gráfico, indicadores e simuladores')} />
            {r ? <Quote r={r} token={addr} /> : null}
            <Anchor id="conv" label={t('Conversor')} sub={t('Token em qualquer moeda e quanto você recebe')} />
            {r ? <Converter symbol={r.info?.symbol ?? ''} price={r.market?.price || r.coin?.price || 0} reserveUsd={Math.max(0, ...r.pools.map((p) => p.reserveUsd))} /> : null}
            {r ? (
              <Fold anchor={t('Projeto')} title={t('Projeto e contrato')} hint={t('SITE, WHITEPAPER, REDES · QUEM PODE CRIAR OU CONGELAR · OFERTA')}>
                <Project r={r} />
                <Anatomy r={r} />
              </Fold>
            ) : null}
            {r ? (
              <Fold anchor={t('Notícias')} title={t('Notícias')} hint={t('O QUE SAIU NO PERÍODO E COMO O PREÇO REAGIU')}>
                <News r={r} days={days} />
              </Fold>
            ) : null}
            {r ? (
              <Fold anchor={t('Dinheiro')} title={t('O dinheiro no período')} hint={t('DESEMPENHO, QUEM COMPROU E QUEM VENDEU')}>
                <PeriodCard r={r} days={days} />
              </Fold>
            ) : null}

            <Fold anchor={t('Quem é quem')} title={t('Quem é quem')} hint={clues.length ? tp(clues.length, '{n} PISTA', '{n} PISTAS') + ' · ' + t('BLOCO 0, MAIORES CARTEIRAS') : t('BLOCO 0, MAIORES CARTEIRAS')} open={clues.length > 0}>
              <SectionHead title={t("QUEM ENTROU ANTES DE VOCÊ")} />
              {clues.length === 0 ? <Body color={C.mute}>
                  {isPump
                    ? t('Ainda não há pistas calculadas para este lançamento.')
                    : t('As pistas de lançamento valem para tokens da pump.fun. Para este token, olhe a liquidez e a concentração acima.')}
                </Body> : null}
              {clues.map((c, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
                  <View style={{ width: 24, height: 24, borderRadius: 18, borderWidth: 2, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.serif, fontSize: 13, color: C.ink }}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.sansSemi, fontSize: 14.5, color: C.ink }}>{c.title}</Text>
                    <Body size={12.5} style={{ marginTop: 2 }}>{c.fact}</Body>
                    <Body size={11.5} color={C.mute} style={{ marginTop: 3 }}>
                      <Text style={{ fontFamily: F.sansSemi, color: C.ink }}>{t("Por que importa:")} </Text>
                      {c.why}
                    </Body>
                    {c.wallets.length ? (
                      <Link label={tp(c.wallets.length, 'Investigar a carteira por trás', 'Investigar as {n} carteiras por trás')} onPress={() => investigate(c.title, c.wallets)} />
                    ) : null}
                  </View>
                </View>
              ))}

              {r ? <Holders r={r} dev={info.developer_address} onPick={(w) => investigate(t('Carteira entre as maiores'), [w])} /> : null}
              {realTop.length > 1 ? <Link label={t('Investigar as {n} maiores (sem a pool)', { n: realTop.length })} onPress={() => investigate(t('As maiores carteiras, sem a pool'), realTop)} /> : null}
            </Fold>
            {r ? (
              <Fold anchor={t('Anotações')} title={t('Minhas anotações')} hint={t('SÓ VOCÊ VÊ')}>
                <TokenNote address={addr} symbol={info.symbol} name={info.name} />
              </Fold>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
              <Button flex label={t("Seguir o dinheiro")} onPress={() => router.push({ pathname: '/pistas', params: { token: addr } })} />
              <Button dark={false} label={t("Vender em partes")} onPress={() => router.push({ pathname: '/sell/[addr]', params: { addr } })} />
            </View>
            <Foot>{t("DADOS: COINGECKO · PISTAS SÃO FATOS DA BLOCKCHAIN, NÃO PREVISÃO · VENDA PELA JUPITER, ASSINADA NA SUA CARTEIRA")}</Foot>
          </>
        ) : null}
      </SectionScroll>
    </View>
  )
}

