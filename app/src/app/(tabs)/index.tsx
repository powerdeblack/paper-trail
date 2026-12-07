import { useRouter } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Image, Modal, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ClueRow } from '../../components/RadarList'
import { Body, Button, CALC, Chevron, FATO, Foot, Legend as Origem, Link, Mono, Stamp, Tag, Tap as Pressable, TapCard } from '../../components/ui'
import { fetchRadar } from '../../lib/radar'
import { amountShort, pct, short, summarizeWallet, usd, usdShort, type Position } from '../../lib/analysis'
import { ALL, NETWORK_NAME, isLive, loadWallet, networkOf, snapshot, useAsync, useWalletAddress } from '../../lib/data'
import { loc, t, tp } from '../../lib/i18n'
import { useDossie, useProfile, type DossieWallet } from '../../lib/profile'
import type { PnlStat, WalletData } from '../../lib/types'
import { C, F, S, TS } from '../../theme'

const n = (x: any) => parseFloat(x ?? '0') || 0
/** Valor principal: em reais no português, em dólar nos outros idiomas. */
// Valores sempre em dólar, como a CoinGecko informa.
const money = (v: number, d = 0) => usd(v, d)

/** Tokens comprados que ainda estão na carteira: quanto custaram e quanto valem hoje (só Solana, conferido no saldo). */
function held(w: WalletData | null | undefined, s: PnlStat) {
  if (networkOf(w?.wallet_address ?? '') !== 'solana') return { cost: 0, now: 0 }
  const traded = Math.max(0, n(s.total_buy_token_amount) - n(s.total_sell_token_amount))
  const b = w?.balances?.find((x) => x.address === s.address)
  if (!b || !traded) return { cost: 0, now: 0 }
  const qty = Math.min(traded, n(b.balance))
  return { cost: qty * n(s.average_buy_price_usd), now: (n(b.value_usd) * qty) / (n(b.balance) || 1) }
}
/** Perda no que ficou na carteira (0 se não perdeu). */
const parked = (w: WalletData | null | undefined, s: PnlStat) => {
  const h = held(w, s)
  return Math.min(0, h.now - h.cost)
}

/** Totais do rastro (PnL) de uma carteira. Compras e vendas ficam separadas: um swap é uma venda e uma compra do mesmo dinheiro. */
function trail(w?: WalletData | null) {
  const st = w?.pnl?.token_stats ?? []
  const hs = st.map((s) => held(w, s))
  return {
    tokens: st.length,
    inUsd: st.reduce((a, s) => a + n(s.total_buy_usd), 0),
    outUsd: st.reduce((a, s) => a + n(s.total_sell_usd), 0),
    stuck: st.reduce((a, s) => a + parked(w, s), 0),
    heldCost: hs.reduce((a, h) => a + h.cost, 0),
    heldNow: hs.reduce((a, h) => a + h.now, 0),
    realized: st.reduce((a, s) => a + n(s.realized_pnl_usd), 0),
    moves: st.reduce((a, s) => a + (s.total_buy_count ?? 0) + (s.total_sell_count ?? 0), 0),
  }
}

export default function Carteira() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { address, setAddress } = useWalletAddress()
  const { profile } = useProfile()
  const { wallets, isDemo } = useDossie()
  const [picker, setPicker] = useState(false)
  const radar = useAsync(() => fetchRadar(), [])
  const inDossie = address === ALL || wallets.some((w) => w.address === address)
  const nameOf = (a: string) => (a === ALL ? t('Todas') : wallets.find((w) => w.address === a)?.label ?? short(a))
  const owner = profile.wallets.find((w) => w.address === profile.owner)

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + S.s, paddingHorizontal: S.xl - 4, paddingBottom: S.xl }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 40 }}>
          <Text style={{ fontFamily: F.serif, fontSize: 22, color: C.ink, letterSpacing: -0.5 }}>
            Paper Trail<Text style={{ color: C.red }}>.</Text>
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
            <Pressable onPress={() => setPicker(true)} accessibilityRole="button" accessibilityLabel={t('Trocar de carteira')} style={{ borderWidth: 1, borderColor: C.ink, borderRadius: 999, paddingHorizontal: S.m, paddingVertical: 6 }}>
              <Mono size={11} color={C.ink}>{t('Carteiras')} ▾</Mono>
            </Pressable>
            <Pressable onPress={() => router.push('/perfil')} accessibilityLabel={t('Perfil')} style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: C.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}>
              {profile.photo ? <Image source={{ uri: profile.photo }} style={{ width: 34, height: 34 }} /> : <Text style={{ fontFamily: F.serif, fontSize: 15, color: C.ink }}>{(profile.name || 'P').slice(0, 1).toUpperCase()}</Text>}
            </Pressable>
          </View>
        </View>
        <Mono size={TS.label} style={{ marginTop: S.xs }}>
          {isLive ? t('DADOS AO VIVO · COINGECKO') : t('DEMONSTRAÇÃO · DADOS DE {d}', { d: new Date(snapshot.capturedAt).toLocaleDateString(loc()) })}
        </Mono>

        {owner ? (
          <View style={{ marginTop: S.m, flexDirection: 'row', alignItems: 'center', gap: S.s }}>
            <Stamp text={t('ASSINADO PELA CARTEIRA')} color={C.green} rotate={-2} />
            <Mono size={TS.label}>{profile.name ? `${profile.name} · ` : ''}{short(owner.address)}</Mono>
          </View>
        ) : (
          <TapCard onPress={() => router.push('/perfil')} label={t('Conectar e assinar')} style={{ marginTop: S.m, flexDirection: 'row', alignItems: 'center', gap: S.m }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.serifSemi, fontSize: 17, color: C.ink }}>{t('Abra o dossiê da sua carteira')}</Text>
              <Body size={TS.small}>{t('conecte e assine pela carteira do celular · não move fundos')}</Body>
            </View>
            <Chevron />
          </TapCard>
        )}

        {/* Dossiê: as carteiras do usuário, ligadas */}
        {inDossie ? (
          <>
            <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.l, letterSpacing: 1.2 }}>
              {isDemo ? t('DOSSIÊ DE EXEMPLO') : t('MEU DOSSIÊ')} · {tp(wallets.length, '{n} CARTEIRA', '{n} CARTEIRAS')} · {tp(new Set(wallets.map((m) => m.network)).size, '{n} REDE', '{n} REDES')}
            </Mono>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: S.s, marginHorizontal: -(S.xl - 4) }} contentContainerStyle={{ paddingHorizontal: S.xl - 4, gap: S.s }}>
              {[ALL, ...wallets.map((m) => m.address)].map((a) => {
                const on = a === address
                return (
                  <Pressable key={a} onPress={() => setAddress(a)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                    style={{ paddingHorizontal: S.m, paddingVertical: S.s - 2, borderRadius: 6, borderWidth: 1.5, borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent' }}>
                    <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: on ? C.paper : C.ink }}>{nameOf(a)}</Text>
                    <Text style={{ fontFamily: F.mono, fontSize: 10, color: on ? C.paper : C.mute }}>{a === ALL ? t('juntas') : `${NETWORK_NAME[networkOf(a)]} · ${short(a)}`}</Text>
                  </Pressable>
                )
              })}
            </ScrollView>
          </>
        ) : (
          <View style={{ marginTop: S.l, flexDirection: 'row', alignItems: 'center', gap: S.s, flexWrap: 'wrap' }}>
            <Mono size={TS.label} color={C.ink} bold>{NETWORK_NAME[networkOf(address)].toUpperCase()} · {short(address)}</Mono>
            <Pressable onPress={() => setAddress(ALL)}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 12, color: C.red, textDecorationLine: 'underline' }}>{t('voltar ao dossiê')} ›</Text>
            </Pressable>
          </View>
        )}

        {address === ALL ? <AllView wallets={wallets} onOpen={setAddress} /> : <OneView address={address} />}

        {radar.data?.clues.length ? (
          <View style={{ marginTop: S.l + 4 }}>
            <View style={{ position: 'absolute', right: 10, top: -14, zIndex: 2, backgroundColor: C.paper, paddingHorizontal: 4 }}>
              <Stamp text={t('PISTAS QUENTES')} rotate={3} />
            </View>
            <View style={{ borderWidth: 1.5, borderColor: C.ink, borderRadius: 10, backgroundColor: C.card, paddingHorizontal: S.m, paddingTop: S.m }}>
              <Mono size={TS.label} color={C.ink} style={{ letterSpacing: 1 }}>● {t('RADAR · ATUALIZA A CADA 5 MIN')}</Mono>
              {radar.data.clues.slice(0, 3).map((c, i) => (
                <ClueRow key={c.id} c={c} rank={i + 1} />
              ))}
              <Link label={t('Ver o ranking completo')} onPress={() => router.push('/radar')} style={{ marginVertical: S.xs }} />
            </View>
          </View>
        ) : null}
        <Foot>{t('PREÇOS, LIQUIDEZ E NEGOCIAÇÕES: COINGECKO · VALOR DE SAÍDA E RASTRO: CALCULADOS PELO PAPER TRAIL · NÃO É RECOMENDAÇÃO')}</Foot>
      </ScrollView>
      <Picker
        visible={picker}
        wallets={wallets}
        onClose={() => setPicker(false)}
        onSignIn={() => {
          setPicker(false)
          router.push('/perfil')
        }}
        onPick={(a) => {
          setAddress(a)
          setPicker(false)
        }}
      />
    </View>
  )
}

/** Uma carteira: mesmas seções em qualquer rede (Agora → Rastro → Operações). */
function OneView({ address }: { address: string }) {
  const router = useRouter()
  const w = useAsync(() => loadWallet(address), [address])
  const net = w.data?.network ?? networkOf(address)
  const hasBalances = !!w.data && w.data.balances.length > 0
  const sum = w.data && hasBalances ? summarizeWallet(w.data) : null
  const empty = !!sum && sum.shownUsd < 1

  if (w.loading) return <ActivityIndicator style={{ marginTop: 60 }} color={C.ink} />
  if (w.error) return <Body style={{ marginTop: S.xl }} color={C.red}>{w.error}</Body>
  if (!w.data) return null
  return (
    <>
      <Part n="1" title={t('AGORA')} sub={t('quanto você receberia vendendo tudo')} />
      {sum ? (
        <>
          <Text style={{ fontFamily: F.serif, fontSize: TS.display + 4, color: C.ink, letterSpacing: -1.5, lineHeight: 56 }} accessibilityLabel={`${t('Valor de saída')} ${money(sum.exitUsd, 2)}`}>
            {money(sum.exitUsd, empty ? 2 : 0)}
          </Text>
          <Mono size={9.5}>{CALC} {t('CALCULADO PELO PAPER TRAIL COM SALDO E LIQUIDEZ DA COINGECKO')}</Mono>
          {sum.gap > 0.005 ? (
            <Body>
              {t('A carteira mostra')} <Text style={{ fontFamily: F.mono, textDecorationLine: 'line-through', textDecorationColor: C.red }}>{usd(sum.shownUsd, empty ? 2 : 0)}</Text>. {t('Na real:')}{' '}
              <Text style={{ fontFamily: F.monoBold, backgroundColor: C.hl }}>{usd(sum.exitUsd, empty ? 2 : 0)}</Text>
              {sum.gap > 0.1 ? <Text style={{ fontFamily: F.sansSemi, color: C.red }}>{' · ' + t('{p} some na venda', { p: pct(sum.gap) })}</Text> : null}
            </Body>
          ) : (
            <Body>{t('Valor mostrado e valor de venda quase iguais: {v}.', { v: usd(sum.shownUsd, 2) })}</Body>
          )}
          <View style={{ marginTop: S.m }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: S.xs, borderBottomWidth: 1, borderBottomColor: C.ink }}>
              <Mono size={TS.label}>{t('POSIÇÃO')}</Mono>
              <Mono size={TS.label}>{t('MOSTRA → RECEBE')}</Mono>
            </View>
            {sum.positions.length === 0 ? <Body color={C.mute} style={{ marginTop: S.s }}>{t('Nenhuma posição com valor.')}</Body> : null}
            {sum.positions.slice(0, 12).map((p) => (
              <Row key={p.address} p={p} onPress={() => router.push({ pathname: '/token/[addr]', params: { addr: p.address } })} />
            ))}
            {sum.hidden.length > 0 ? (
              <Body size={TS.small} color={C.mute} style={{ marginTop: S.s }}>
                {tp(sum.hidden.length, '{n} token sem valor de venda fica oculto.', '{n} tokens sem valor de venda ficam ocultos.')}
              </Body>
            ) : null}
          </View>
        </>
      ) : (
        <>
          <Text style={{ fontFamily: F.serif, fontSize: TS.display + 4, color: C.line, lineHeight: 56 }}>—</Text>
          <Body>
            {net === 'solana'
              ? t('Nenhum token com valor nesta carteira agora.')
              : t('A CoinGecko ainda não informa saldos da {r}, só negociações. O valor de saída aparece nas carteiras Solana do dossiê.', { r: NETWORK_NAME[net] })}
          </Body>
        </>
      )}

      <Part n="2" title={t('RASTRO')} sub={t('por onde o dinheiro passou')} />
      <Rastro w={w.data} net={net} />

      {w.data.pnl && w.data.pnl.token_stats.length > 0 ? (
        <>
          <Part n="3" title={t('OPERAÇÕES')} sub={t('datas, vendas e onde ficou preso')} />
          <TapCard onPress={() => router.push({ pathname: '/story/[addr]', params: { addr: address } })} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.serifSemi, fontSize: 18, color: C.ink }}>{tp(w.data.pnl.token_stats.length, 'Abrir a operação', 'Abrir as {n} operações')}</Text>
              <Body size={TS.small}>{t('quando entrou, quando saiu, quanto realizou')}</Body>
            </View>
            <Chevron />
          </TapCard>
        </>
      ) : null}
    </>
  )
}

/** Todas as carteiras do dossiê juntas: a mesma régua (Agora → Rastro), somada e por carteira. */
function AllView({ wallets, onOpen }: { wallets: DossieWallet[]; onOpen: (a: string) => void }) {
  const key = wallets.map((w) => w.address).join(',')
  const all = useAsync(() => Promise.all(wallets.map((m) => loadWallet(m.address).catch(() => null))), [key])
  if (all.loading) return <ActivityIndicator style={{ marginTop: 60 }} color={C.ink} />
  const ws = all.data ?? []
  const rows = wallets.map((m, i) => {
    const w = ws[i]
    const sum = w && w.balances.length ? summarizeWallet(w) : null
    return { m, w, exit: sum?.exitUsd ?? null, t: trail(w) }
  })
  const exit = rows.reduce((s, r) => s + (r.exit ?? 0), 0)
  const tot = rows.reduce(
    (s, r) => ({ inUsd: s.inUsd + r.t.inUsd, outUsd: s.outUsd + r.t.outUsd, stuck: s.stuck + r.t.stuck, realized: s.realized + r.t.realized }),
    { inUsd: 0, outUsd: 0, stuck: 0, realized: 0 },
  )
  const hasRonin = wallets.some((w) => w.network !== 'solana')
  return (
    <>
      <Part n="1" title={t('AGORA')} sub={t('somando as carteiras com saldo informado')} />
      <Text style={{ fontFamily: F.serif, fontSize: TS.display + 4, color: C.ink, letterSpacing: -1.5, lineHeight: 56 }}>{money(exit, exit < 1 ? 2 : 0)}</Text>
      <Mono size={9.5}>{CALC} {t('CALCULADO PELO PAPER TRAIL COM SALDO E LIQUIDEZ DA COINGECKO')}</Mono>
      <Body>{hasRonin ? t('Valor de saída das carteiras Solana. A Ronin entra no rastro, porque a CoinGecko não informa saldos dela.') : t('Valor de saída somado das carteiras do dossiê.')}</Body>

      <Part n="2" title={t('RASTRO')} sub={tp(wallets.length, 'o dinheiro na carteira', 'o dinheiro nas {n} carteiras')} />
      <View style={{ flexDirection: 'row', borderTopWidth: 2, borderBottomWidth: 2, borderColor: C.ink }}>
        <Ledger label={`${FATO} ${t('COMPROU · US$')}`} v={amountShort(tot.inUsd)} />
        <Ledger label={`${FATO} ${t('VENDEU · US$')}`} v={amountShort(tot.outUsd)} color={C.green} border />
        <Ledger label={`${FATO} ${t('REALIZADO · US$')}`} v={(tot.realized < 0 ? '−' : '+') + amountShort(tot.realized)} color={tot.realized >= 0 ? C.green : C.red} border />
      </View>
      {tot.stuck < -0.005 ? (
        <Body size={TS.small} style={{ marginTop: S.xs }}>
          <Text style={{ fontFamily: F.sansSemi, color: C.red }}>{t('Perda no que ficou')}: −{usdShort(-tot.stuck)}</Text> {t('em tokens que ainda estão nas carteiras Solana (conferido no saldo).')}
        </Body>
      ) : null}
      <Origem />
      {rows.map((r) => (
        <Pressable key={r.m.address} onPress={() => onOpen(r.m.address)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, paddingVertical: S.m, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>{r.m.label}</Text>
            <Mono size={TS.label}>{NETWORK_NAME[r.m.network].toUpperCase()} · {short(r.m.address)}</Mono>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: F.monoBold, fontSize: 13, color: C.ink }}>{r.exit != null ? t('sai {v}', { v: usd(r.exit, r.exit < 100 ? 2 : 0) }) : t('saldo —')}</Text>
            <Text style={{ fontFamily: F.mono, fontSize: 10.5, color: r.t.stuck < -0.5 ? C.red : C.mute }}>
              {r.t.tokens ? t('comprou {v}', { v: usdShort(r.t.inUsd) }) + (r.t.stuck < -0.5 ? ' · ' + t('{v} a menos no que ficou', { v: usdShort(-r.t.stuck) }) : '') : t('sem negociações')}
            </Text>
          </View>
          <Chevron />
        </Pressable>
      ))}
    </>
  )
}

function Part({ n: num, title, sub }: { n: string; title: string; sub: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s, marginTop: S.xl, marginBottom: S.s, paddingBottom: S.xs, borderBottomWidth: 1, borderBottomColor: C.ink }}>
      <Text style={{ fontFamily: F.serif, fontSize: 15, color: C.red }}>{num}</Text>
      <Mono size={TS.label + 0.5} color={C.ink} bold style={{ letterSpacing: 1.2 }}>{title}</Mono>
      <Mono size={TS.label} style={{ flexShrink: 1 }}>{sub}</Mono>
    </View>
  )
}

function Rastro({ w, net }: { w: WalletData; net: string }) {
  const p = w.pnl
  if (!p || !p.token_stats.length) return <Body color={C.mute}>{t('Nenhuma negociação registrada em {r} para esta carteira.', { r: NETWORK_NAME[net] })}</Body>
  const st = p.token_stats
  const tr = trail(w)
  const solana = networkOf(w.wallet_address) === 'solana'
  const top = [...st].sort((a, b) => n(b.total_buy_usd) + n(b.total_sell_usd) - n(a.total_buy_usd) - n(a.total_sell_usd)).slice(0, 5)
  const max = Math.max(...top.map((s) => Math.max(n(s.total_buy_usd), n(s.total_sell_usd))), 1)
  return (
    <>
      <Body>
        {tp(tr.moves, '{n} negócio', '{n} negócios')} {tp(tr.tokens, 'em {n} token', 'em {n} tokens')}. {t('Uma troca de um token por outro conta como uma venda e uma compra do mesmo dinheiro.')}
      </Body>
      <View style={{ flexDirection: 'row', marginTop: S.s, borderTopWidth: 2, borderBottomWidth: 2, borderColor: C.ink }}>
        <Ledger label={`${FATO} ${t('COMPROU · US$')}`} v={amountShort(tr.inUsd)} />
        <Ledger label={`${FATO} ${t('VENDEU · US$')}`} v={amountShort(tr.outUsd)} color={C.green} border />
        {solana ? (
          <Ledger label={`${CALC} ${t('AINDA TEM · US$')}`} v={amountShort(tr.heldNow)} color={tr.heldNow < tr.heldCost * 0.9 ? C.red : C.ink} border />
        ) : (
          <Ledger label={`${FATO} ${t('REALIZADO · US$')}`} v={(tr.realized < 0 ? '−' : '+') + amountShort(tr.realized)} color={tr.realized >= 0 ? C.green : C.red} border />
        )}
      </View>
      <Body size={TS.small} color={C.mute} style={{ marginTop: S.xs }}>
        {solana
          ? tr.heldCost > 0.005
            ? t('Ainda tem: os tokens comprados que continuam na carteira custaram {c} e hoje valem {v}', { c: usdShort(tr.heldCost), v: usdShort(tr.heldNow) }) +
              (tr.heldNow < tr.heldCost ? ` (${t('{v} a menos', { v: usdShort(tr.heldCost - tr.heldNow) })}).` : '.')
            : t('Ainda tem: nada do que foi comprado continua na carteira.')
          : t('Realizado: lucro ou perda nas vendas. O que ainda está na carteira não entra, porque a CoinGecko não informa saldos da {r}.', { r: NETWORK_NAME[net] })}
      </Body>
      <Origem />
      {top.map((s) => {
        const b = n(s.total_buy_usd)
        const v = n(s.total_sell_usd)
        const pk = parked(w, s)
        const r = n(s.realized_pnl_usd)
        const turns = s.total_buy_count + s.total_sell_count
        const line =
          v < b * 0.1
            ? t('comprou {v} e quase não vendeu', { v: usdShort(b) })
            : tp(turns, '{n} negócio', '{n} negócios') + ' · ' + t(r >= 0 ? 'vendeu com {v} de lucro' : 'vendeu com {v} de perda', { v: usdShort(Math.abs(r)) })
        return (
          <View key={s.address} style={{ paddingVertical: S.s + 2, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>{s.symbol}</Text>
              {pk < -1 ? <Text style={{ fontFamily: F.monoBold, fontSize: 11.5, color: C.red }}>{t('{v} a menos no que ficou', { v: usdShort(-pk) })}</Text> : null}
            </View>
            <View style={{ marginTop: 5, gap: 3 }}>
              <View style={{ height: 5, width: `${(b / max) * 100}%`, backgroundColor: C.ink }} />
              <View style={{ height: 5, width: `${Math.max(1, (v / max) * 100)}%`, backgroundColor: C.green }} />
            </View>
            <Body size={TS.small} style={{ marginTop: 4 }}>{line}.</Body>
          </View>
        )
      })}
      <View style={{ flexDirection: 'row', gap: S.l, marginTop: S.s }}>
        <Legend color={C.ink} text={t('comprou')} />
        <Legend color={C.green} text={t('vendeu')} />
      </View>
    </>
  )
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 14, height: 5, backgroundColor: color }} />
      <Mono size={TS.label}>{text}</Mono>
    </View>
  )
}

function Row({ p, onPress }: { p: Position; onPress: () => void }) {
  const lost = p.impact > 0.02
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>{p.symbol}</Text>
          {p.isPump ? <Tag text="PUMP.FUN" color={C.purple} /> : null}
        </View>
        <Body size={11.5} color={C.mute}>
          {p.reserveUsd > 0 ? t('liquidez {v}', { v: usdShort(p.reserveUsd) }) : t('sem liquidez encontrada')}
          {p.h24 ? ' · ' + t('{p} em 24h', { p: `${p.h24 > 0 ? '+' : ''}${p.h24.toFixed(0)}%` }) : ''}
        </Body>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {lost ? <Text style={{ fontFamily: F.mono, fontSize: 11, color: C.mute, textDecorationLine: 'line-through', textDecorationColor: C.red }}>{usd(p.shownUsd, p.shownUsd < 100 ? 2 : 0)}</Text> : null}
        <Text style={{ fontFamily: F.monoBold, fontSize: 15, color: C.ink }}>{usd(p.exitUsd, p.exitUsd < 100 ? 2 : 0)}</Text>
        <Text style={{ fontFamily: F.mono, fontSize: 10, color: lost ? C.red : C.green }}>{t('sair custa {p}', { p: p.impact < 0.001 ? '<0,1%' : pct(p.impact, p.impact < 0.1 ? 1 : 0) })}</Text>
      </View>
      <View style={{ alignSelf: 'center' }}>
        <Chevron />
      </View>
    </Pressable>
  )
}

function Ledger({ label, v, color, border }: { label: string; v: string; color?: string; border?: boolean }) {
  return (
    <View style={{ flex: 1, paddingVertical: 9, paddingHorizontal: 8, borderLeftWidth: border ? 1 : 0, borderLeftColor: C.line }}>
      <Mono size={9.5}>{label}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: 19, color: color ?? C.ink, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>
        {v}
      </Text>
    </View>
  )
}

/** Escolher qual carteira ver: as do dossiê, ou colar qualquer endereço (só leitura). */
function Picker({ visible, wallets, onClose, onPick, onSignIn }: { visible: boolean; wallets: DossieWallet[]; onClose: () => void; onPick: (a: string) => void; onSignIn: () => void }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const valid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text.trim()) || /^0x[0-9a-fA-F]{40}$/.test(text.trim())
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(27,26,22,0.45)' }} onPress={onClose} />
      <View style={{ backgroundColor: C.paper, padding: 20, borderTopWidth: 3, borderTopColor: C.ink }}>
        <Text style={{ fontFamily: F.serif, fontSize: 22, color: C.ink }}>{t('Qual carteira?')}</Text>
        {wallets.map((s) => (
          <Opt key={s.address} t={s.label} s={`${NETWORK_NAME[s.network]} · ${short(s.address)}`} onPress={() => onPick(s.address)} />
        ))}
        <Body size={12} color={C.mute} style={{ marginTop: 14 }}>{t('Ou cole o endereço de uma carteira (só leitura)')}</Body>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v)
            setErr('')
          }}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={t('Endereço da carteira')}
          placeholderTextColor={C.mute}
          style={{ marginTop: 6, borderWidth: 1, borderColor: C.ink, borderRadius: 8, padding: 12, fontFamily: F.mono, fontSize: 13, color: C.ink, backgroundColor: C.card }}
        />
        {err ? <Body size={12} color={C.red} style={{ marginTop: 6 }}>{err}</Body> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Button flex dark={false} label={t('Ver esta carteira')} onPress={() => (valid ? onPick(text.trim()) : setErr(t('Endereço inválido.')))} />
          <Button flex label={t('Entrar com a carteira')} onPress={onSignIn} />
        </View>
      </View>
    </Modal>
  )
}

function Opt({ t: title, s, onPress }: { t: string; s: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>{title}</Text>
        <Mono size={11}>{s}</Mono>
      </View>
      <Chevron />
    </Pressable>
  )
}
