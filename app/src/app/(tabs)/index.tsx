import { useRouter } from 'expo-router'
import { Cover } from '../../components/Cover'
import { Loading } from '../../components/Loading'
import { Anchor, SectionScroll } from '../../components/Sections'
import { WalletBook } from '../../components/WalletBook'
import { Lockup } from '../../components/Logo'
import { TokenIcon } from '../../components/TokenIcon'
import { SparkBg } from '../../components/SparkBg'
import { useState } from 'react'
import { Image, Modal, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { pasted } from '../../components/TokenSearch'
import { Sheet, Body, Button, Chevron, Foot, Link, Mono, Stamp, Tag, Tap as Pressable, TapCard } from '../../components/ui'
import { pct, short, signedUsd, summarizeWallet, tick, usd, usdShort, type Position } from '../../lib/analysis'
import { ALL, NETWORK_NAME, cg, isLive, loadWallet, networkOf, snapshot, useAsync, useSparks, useWalletAddress } from '../../lib/data'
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
    /** A CoinGecko lista até 100 tokens; o total e o lucro oficiais contam todos. */
    tokens: Math.max(st.length, n(w?.pnl?.total_tokens)),
    listed: st.length,
    inUsd: st.reduce((a, s) => a + n(s.total_buy_usd), 0),
    outUsd: st.reduce((a, s) => a + n(s.total_sell_usd), 0),
    stuck: st.reduce((a, s) => a + parked(w, s), 0),
    heldCost: hs.reduce((a, h) => a + h.cost, 0),
    heldNow: hs.reduce((a, h) => a + h.now, 0),
    realized: w?.pnl?.total_realized_pnl_usd != null ? n(w.pnl.total_realized_pnl_usd) : st.reduce((a, s) => a + n(s.realized_pnl_usd), 0),
    /** Resultado total: o que ganhou nas vendas + a diferença do que ainda tem (custo × valor hoje). */
    get result() { return this.realized + this.heldNow - this.heldCost },
    moves: st.reduce((a, s) => a + (s.total_buy_count ?? 0) + (s.total_sell_count ?? 0), 0),
  }
}

export default function Carteira() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { address, setAddress } = useWalletAddress()
  const { profile } = useProfile()
  const { wallets: every, isDemo } = useDossie()
  // Por enquanto o app é só Solana: outras redes ficam guardadas no perfil, mas fora da tela principal.
  const wallets = every.filter((w) => w.network === 'solana')
  const [picker, setPicker] = useState(false)
  const inDossie = address === ALL || wallets.some((w) => w.address === address)
  const nameOf = (a: string) => (a === ALL ? t('Todas') : wallets.find((w) => w.address === a)?.label ?? short(a))
  const owner = profile.wallets.find((w) => w.address === profile.owner)

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <SectionScroll contentContainerStyle={{ paddingTop: S.s, paddingHorizontal: S.xl - 4, paddingBottom: S.xl }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 40 }}>
          <Lockup size={30} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
            <Pressable onPress={() => setPicker(true)} accessibilityRole="button" accessibilityLabel={t('Trocar de carteira')} style={{ borderWidth: 1, borderColor: C.ink, borderRadius: 999, paddingHorizontal: S.m, paddingVertical: 6 }}>
              <Mono size={11} color={C.ink}>{t('Carteiras')} ▾</Mono>
            </Pressable>
            <Pressable onPress={() => router.push('/perfil')} accessibilityLabel={t('Perfil')} style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: C.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}>
              {profile.photo ? <Image source={{ uri: profile.photo }} style={{ width: 34, height: 34 }} /> : <Text style={{ fontFamily: F.serif, fontSize: 15, color: C.ink }}>{(profile.name || 'P').slice(0, 1).toUpperCase()}</Text>}
            </Pressable>
          </View>
        </View>
        <Cover name="carteira" top={S.s} />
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
              {isDemo ? t('DOSSIÊ DE EXEMPLO') : t('MEU DOSSIÊ')} · {tp(wallets.length, '{n} CARTEIRA', '{n} CARTEIRAS')}
            </Mono>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: S.s, marginHorizontal: -(S.xl - 4) }} contentContainerStyle={{ paddingHorizontal: S.xl - 4, gap: S.s }}>
              {[ALL, ...wallets.map((m) => m.address)].map((a) => {
                const on = a === address
                return (
                  <Pressable key={a} onPress={() => setAddress(a)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                    style={{ paddingHorizontal: S.m, paddingVertical: S.s - 2, borderRadius: 12, borderWidth: 1, borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent' }}>
                    <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: on ? C.paper : C.ink }}>{nameOf(a)}</Text>
                    <Text style={{ fontFamily: F.mono, fontSize: 10, color: on ? C.paper : C.mute }}>{a === ALL ? t('juntas') : short(a)}</Text>
                  </Pressable>
                )
              })}
            </ScrollView>
          </>
        ) : (
          <View style={{ marginTop: S.l, flexDirection: 'row', alignItems: 'center', gap: S.s, flexWrap: 'wrap' }}>
            <Mono size={TS.label} color={C.ink} bold>{NETWORK_NAME[networkOf(address)].toUpperCase()} · {short(address)}</Mono>
            <Pressable onPress={() => setAddress(ALL)}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 12, color: C.ink, textDecorationLine: 'underline' }}>{t('voltar ao dossiê')} ›</Text>
            </Pressable>
          </View>
        )}

        {address === ALL ? <AllView wallets={wallets} onOpen={setAddress} /> : <OneView address={address} />}

        <Foot>{t('PREÇOS, LIQUIDEZ E NEGOCIAÇÕES: COINGECKO · VALOR DE SAÍDA E RASTRO: CALCULADOS PELO PAPER TRAIL · NÃO É RECOMENDAÇÃO')}</Foot>
      </SectionScroll>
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
  const [allPos, setAllPos] = useState(false)
  const w = useAsync(() => loadWallet(address), [address])
  const net = w.data?.network ?? networkOf(address)
  const hasBalances = !!w.data && w.data.balances.length > 0
  const sum = w.data && hasBalances ? summarizeWallet(w.data) : null
  const sparks = useSparks((sum?.positions ?? []).slice(0, allPos ? 40 : 6).map((p) => p.address))

  if (w.loading) return <Loading style={{ marginTop: 40 }} />
  if (w.error) return <Body style={{ marginTop: S.xl }} color={C.red}>{w.error}</Body>
  if (!w.data) return null
  return (
    <>
      {sum ? (
        <>
          <Hero exit={sum.exitUsd} shown={sum.shownUsd} />
          <Result realized={trail(w.data).realized} heldCost={trail(w.data).heldCost} heldNow={trail(w.data).heldNow} trades={!!w.data.pnl?.token_stats.length} worth={sum.exitUsd} />
          <Part n="1" title={t('POSIÇÕES')} sub={t('o que você recebe vendendo cada uma')} />
          <Sheet>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: S.xs, borderBottomWidth: 1, borderBottomColor: C.ink }}>
              <Mono size={TS.label}>{t('TOKEN · PREÇO · 24 H')}</Mono>
              <Mono size={TS.label}>{t('VOCÊ RECEBE')}</Mono>
            </View>
            {sum.positions.length === 0 ? <Body color={C.mute} style={{ marginTop: S.s }}>{t('Nenhuma posição com valor.')}</Body> : null}
            {sum.positions.slice(0, allPos ? 40 : 6).map((p) => (
              <Row key={p.address} p={p} spark={sparks[p.address]} onPress={() => router.push({ pathname: '/token/[addr]', params: { addr: p.address } })} />
            ))}
            {sum.positions.length > 6 ? (
              <Pressable onPress={() => setAllPos(!allPos)} accessibilityRole="button" style={{ paddingTop: S.s }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{allPos ? t('Mostrar menos') : t('Ver todas as {n} posições', { n: sum.positions.length })}</Text>
              </Pressable>
            ) : null}
            {sum.hidden.length > 0 ? (
              <Body size={TS.small} color={C.mute} style={{ marginTop: S.s }}>
                {tp(sum.hidden.length, '{n} token sem valor de venda fica oculto.', '{n} tokens sem valor de venda ficam ocultos.')}
              </Body>
            ) : null}
          </Sheet>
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

      <Part n="2" title={t('RASTRO')} sub={t('resultado de cada token')} />
      <Sheet>
        <Rastro w={w.data} net={net} />
      </Sheet>

      {net === 'solana' ? (
        <>
          <Part n="3" title={t('O LIVRO')} sub={t('o que chegou, trocou, ganhou e perdeu')} />
          <Sheet>
            <WalletBook address={address} />
          </Sheet>
        </>
      ) : null}

      {w.data.pnl && w.data.pnl.token_stats.length > 0 ? (
        <>
          <Part n={net === 'solana' ? '4' : '3'} title={t('OPERAÇÕES')} sub={t('quando comprou, quando vendeu e para onde foi o dinheiro')} />
          <TapCard onPress={() => router.push({ pathname: '/story/[addr]', params: { addr: address } })} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.serifSemi, fontSize: 18, color: C.ink }}>{t('Ver token por token')}</Text>
              <Body size={TS.small}>{t('quando comprou, quando vendeu, para onde foi o dinheiro e o comprovante')}</Body>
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
  if (all.loading) return <Loading style={{ marginTop: 40 }} />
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
  const heldCost = rows.reduce((s, r) => s + r.t.heldCost, 0)
  const heldNow = rows.reduce((s, r) => s + r.t.heldNow, 0)
  return (
    <>
      <Hero exit={exit} />
      <Result realized={tot.realized} heldCost={heldCost} heldNow={heldNow} trades={rows.some((r) => r.t.tokens > 0)} worth={exit} />

      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.xl, letterSpacing: 1.2 }}>{tp(wallets.length, 'A CARTEIRA', 'AS {n} CARTEIRAS')}</Mono>
      <View style={{ marginTop: S.xs, borderTopWidth: 1, borderTopColor: C.ink }}>
        {rows.map((r) => {
          const res = r.t.tokens ? r.t.result : null
          return (
            <Pressable key={r.m.address} onPress={() => onOpen(r.m.address)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, paddingVertical: S.m, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }} numberOfLines={1}>{r.m.label}</Text>
                <Mono size={TS.label}>{short(r.m.address)}</Mono>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: F.monoBold, fontSize: 14, color: C.ink }}>{r.exit != null ? usd(r.exit, r.exit < 100 ? 2 : 0) : '—'}</Text>
                <Text style={{ fontFamily: F.mono, fontSize: 11.5, color: res == null ? C.mute : res >= 0 ? C.green : C.red }}>{res == null ? t('sem negociações') : signedShort(res)}</Text>
              </View>
              <Chevron />
            </Pressable>
          )
        })}
      </View>
    </>
  )
}

const signedShort = (v: number) => (v < 0 ? '−' : '+') + usdShort(Math.abs(v))

/** Quanto vale se vender tudo hoje: o número principal do app. */
function Hero({ exit, shown }: { exit: number; shown?: number }) {
  const gap = shown && shown > 0 ? (shown - exit) / shown : 0
  return (
    <View style={{ marginTop: S.l }}>
      <Mono size={TS.label} color={C.ink} bold style={{ letterSpacing: 1.2 }}>{t('SE VENDER TUDO HOJE, RECEBE')}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: TS.display + 4, color: C.ink, letterSpacing: -1.5, lineHeight: 58 }} numberOfLines={1} adjustsFontSizeToFit>{money(exit, exit < 100 ? 2 : 0)}</Text>
      {shown != null && gap > 0.005 ? (
        <Body>
          {t('A carteira mostra')} <Text style={{ fontFamily: F.mono, textDecorationLine: 'line-through', textDecorationColor: C.red }}>{usd(shown, shown < 100 ? 2 : 0)}</Text>
          {gap > 0.1 ? <Text style={{ fontFamily: F.sansSemi, color: C.red }}>{' · ' + t('{p} some na venda', { p: pct(gap) })}</Text> : null}
        </Body>
      ) : null}
    </View>
  )
}

/** Ganhou ou perdeu até agora, num número só, e uma frase dizendo de onde ele vem. */
function Result({ realized, heldCost, heldNow, trades, worth = 0 }: { realized: number; heldCost: number; heldNow: number; trades: boolean; worth?: number }) {
  if (!trades) return null
  const open = heldNow - heldCost
  const res = realized + open
  const color = res >= 0 ? C.green : C.red
  return (
    <View style={{ marginTop: S.l, paddingTop: S.m, borderTopWidth: 1, borderTopColor: C.line }}>
      <Mono size={TS.label} bold color={color} style={{ letterSpacing: 1.2 }}>{res >= 0 ? t('GANHOU ATÉ AGORA') : t('PERDEU ATÉ AGORA')}</Mono>
      <Text style={{ fontFamily: F.serif, fontSize: 36, color, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{signedShort(res)}</Text>
      <Body size={TS.small} style={{ marginTop: 2 }}>
        {realized >= 0 ? t('{v} de lucro no que já vendeu.', { v: usdShort(realized) }) : t('{v} de perda no que já vendeu.', { v: usdShort(-realized) })}{' '}
        {heldCost > 0.005
          ? open >= 0
            ? t('O que ainda tem vale {v} a mais do que pagou.', { v: usdShort(open) })
            : t('O que ainda tem vale {v} a menos do que pagou.', { v: usdShort(-open) })
          : worth >= 0.01
            ? t('O que tem hoje chegou sem compra (transferência ou recompensa) e não entra no resultado.')
            : t('Não sobrou nada do que comprou.')}
      </Body>
    </View>
  )
}

function Part({ n: num, title, sub }: { n: string; title: string; sub: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s, marginTop: S.xl, marginBottom: S.s, paddingBottom: S.xs, borderBottomWidth: 1, borderBottomColor: C.ink }}>
      <Anchor id={'part-' + title} label={title.charAt(0) + title.slice(1).toLocaleLowerCase()} />
      <Text style={{ fontFamily: F.serif, fontSize: 15, color: C.mute }}>{num}</Text>
      <Mono size={TS.label + 0.5} color={C.ink} bold style={{ letterSpacing: 1.2 }}>{title}</Mono>
      <Mono size={TS.label} style={{ flexShrink: 1 }}>{sub}</Mono>
    </View>
  )
}

function Rastro({ w, net }: { w: WalletData; net: string }) {
  // Hooks antes de qualquer retorno: trocar de uma carteira vazia para uma com negócios não pode mudar a ordem deles.
  const { profile, setTag } = useProfile()
  const [all, setAll] = useState(false)
  const [editing, setEditing] = useState<PnlStat | null>(null)
  const p = w.pnl
  if (!p || !p.token_stats.length) return <Body color={C.mute}>{t('Nenhuma negociação registrada em {r} para esta carteira.', { r: NETWORK_NAME[net] })}</Body>
  const st = p.token_stats
  const tr = trail(w)
  const solana = networkOf(w.wallet_address) === 'solana'
  const tags = profile.tags ?? {}
  const sorted = [...st].sort((a, b) => n(b.total_buy_usd) + n(b.total_sell_usd) - n(a.total_buy_usd) - n(a.total_sell_usd))
  const top = all ? sorted : sorted.slice(0, 3)
  const groups = groupsOf(w, tags)
  return (
    <>
      <Body size={TS.small} color={C.mute}>{tp(tr.tokens, 'Negociou {n} token. Toque no nome para dar uma etiqueta.', 'Negociou {n} tokens. Toque no nome para dar uma etiqueta.')}{tr.tokens > tr.listed ? ' ' + t('A CoinGecko detalha {n} deles; o lucro total conta todos.', { n: tr.listed }) : ''}</Body>
      {top.map((s) => {
        const b = n(s.total_buy_usd)
        const v = n(s.total_sell_usd)
        const h = held(w, s)
        const res = n(s.realized_pnl_usd) + (solana ? h.now - h.cost : 0)
        // Comprou, não vendeu e já não tem: saiu sem venda, o resultado não se sabe (não é "+$0").
        const open = solana && b >= 1 && v < 0.01 && h.cost <= 0.005
        // Dois tokens diferentes com o mesmo nome: o endereço separa.
        const twin = st.some((x) => x.address !== s.address && x.symbol.replace(/^\$+/, '').toUpperCase() === s.symbol.replace(/^\$+/, '').toUpperCase())
        return (
          <View key={s.address} style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: S.s + 2, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <TokenIcon uri={w?.balances?.find((x) => x.address === s.address)?.img} label={s.symbol} size={30} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Pressable onPress={() => setEditing(s)} accessibilityRole="button" accessibilityLabel={t('Etiqueta de {s}', { s: s.symbol })} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }} numberOfLines={1}>{s.symbol}{twin ? ` (${short(s.address)})` : ''}</Text>
                {tags[s.address] ? <Tag text={tags[s.address].toUpperCase()} color={C.purple} /> : null}
              </Pressable>
              <Text style={{ fontFamily: F.mono, fontSize: 11.5, color: C.mute, marginTop: 1 }}>
                {t('comprou {a} · vendeu {b}', { a: usdShort(b), b: usdShort(v) })}{solana && h.cost > 0.005 ? ' · ' + t('ainda tem {v}', { v: usdShort(h.now) }) : ''}{open ? ' · ' + t('saiu sem venda') : ''}
              </Text>
            </View>
            <Text style={{ fontFamily: F.monoBold, fontSize: 14, color: open ? C.mute : res >= 0 ? C.green : C.red }}>{open ? '—' : signedUsd(res)}</Text>
          </View>
        )
      })}
      {sorted.length > 3 ? <Link label={all ? t('Mostrar só os 3 maiores') : t('Ver todos os {n} tokens', { n: sorted.length })} onPress={() => setAll((x) => !x)} style={{ marginTop: S.s }} /> : null}
      <Groups groups={groups} solana={solana} />
      <TagSheet stat={editing} current={editing ? tags[editing.address] : undefined} labels={[...new Set(Object.values(tags))]} onClose={() => setEditing(null)} onSave={(l) => { if (editing) setTag(editing.address, l); setEditing(null) }} />
    </>
  )
}

type Group = { label: string; tokens: number; bought: number; realized: number; heldCost: number; heldNow: number }
/** Compras agrupadas pelas etiquetas da pessoa; o que não tem etiqueta vira "todo o resto". */
function groupsOf(w: WalletData, tags: Record<string, string>): Group[] {
  const st = w.pnl?.token_stats ?? []
  if (!st.some((s) => tags[s.address])) return []
  const REST = '\u0000'
  const by = new Map<string, Group>()
  for (const s of st) {
    const k = tags[s.address] ?? REST
    const g = by.get(k) ?? { label: k, tokens: 0, bought: 0, realized: 0, heldCost: 0, heldNow: 0 }
    const h = held(w, s)
    g.tokens++
    g.bought += n(s.total_buy_usd)
    g.realized += n(s.realized_pnl_usd)
    g.heldCost += h.cost
    g.heldNow += h.now
    by.set(k, g)
  }
  const list = [...by.values()].sort((a, b) => (a.label === REST ? 1 : b.label === REST ? -1 : b.bought - a.bought))
  return list.map((g) => (g.label === REST ? { ...g, label: '' } : g))
}

function Groups({ groups, solana }: { groups: Group[]; solana: boolean }) {
  if (!groups.length) return null
  return (
    <View style={{ marginTop: S.l }}>
      <Mono size={TS.label} color={C.ink} bold>{t('SUAS ETIQUETAS')}</Mono>
      <Body size={12.5} style={{ marginTop: 2 }}>{t('Cada grupo medido sozinho: o que comprou, o que já realizou nas vendas e quanto vale o que ainda tem.')}</Body>
      {groups.map((g) => {
        const open = solana ? g.heldNow - g.heldCost : 0
        const res = g.realized + open
        return (
          <View key={g.label || 'rest'} style={{ paddingVertical: S.s, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: S.s }}>
              {g.label ? <Tag text={g.label.toUpperCase()} color={C.purple} /> : <Mono size={TS.label} bold>{t('TODO O RESTO')}</Mono>}
              <Text style={{ fontFamily: F.monoBold, fontSize: 14, color: res >= 0 ? C.green : C.red }}>{res >= 0 ? '+' : '−'}{usdShort(Math.abs(res))}</Text>
            </View>
            <Mono size={10.5} style={{ marginTop: 3 }}>
              {tp(g.tokens, '{n} token', '{n} tokens')} · {t('comprou {v}', { v: usdShort(g.bought) })} · {t('realizado {v}', { v: (g.realized >= 0 ? '+' : '−') + usdShort(Math.abs(g.realized)) })}
              {solana && g.heldCost > 0.005 ? ' · ' + t('ainda tem {a} (custou {b})', { a: usdShort(g.heldNow), b: usdShort(g.heldCost) }) : ''}
            </Mono>
          </View>
        )
      })}
      <Mono size={9.5} style={{ marginTop: 4 }}>{t('RESULTADO = LUCRO NAS VENDAS + DIFERENÇA DO QUE AINDA TEM · ETIQUETAS SÃO SUAS E FICAM NO SEU PERFIL')}</Mono>
    </View>
  )
}

/** Folha para dar nome a uma compra: o campo começa vazio; as únicas opções prontas são as etiquetas que a pessoa já criou. */
function TagSheet({ stat, current, labels, onClose, onSave }: { stat: PnlStat | null; current?: string; labels: string[]; onClose: () => void; onSave: (label: string | null) => void }) {
  const [text, setText] = useState('')
  const insets = useSafeAreaInsets()
  const opts = labels.slice(0, 10)
  return (
    <Modal visible={!!stat} transparent animationType="slide" onRequestClose={onClose} onShow={() => setText(current ?? '')}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(27,26,22,0.45)' }} onPress={onClose} />
      <View style={{ backgroundColor: C.paper, padding: S.xl - 4, paddingBottom: insets.bottom + S.l, borderTopLeftRadius: 14, borderTopRightRadius: 14 }}>
        <Text style={{ fontFamily: F.serif, fontSize: 22, color: C.ink }}>{t('Etiqueta para {s}', { s: stat?.symbol ?? '' })}</Text>
        <Body size={13} style={{ marginTop: 2 }}>{t('Dê um nome a esta compra para medir o grupo separado do resto da carteira.')}</Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s, marginTop: opts.length ? S.m : 0 }}>
          {opts.map((o) => (
            <Pressable key={o} onPress={() => setText(o)} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 22, borderWidth: 1, borderColor: text === o ? C.purple : C.line, backgroundColor: text === o ? C.purple + '18' : 'transparent' }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: text === o ? C.purple : C.ink }}>{o}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput value={text} onChangeText={(x) => setText(x.slice(0, 24))} placeholder={opts.length ? t('Ou escreva outro nome') : t('Nome da etiqueta')} placeholderTextColor={C.mute} maxLength={24}
          style={{ marginTop: S.m, borderWidth: 1, borderColor: C.ink, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontFamily: F.sans, fontSize: 15, color: C.ink, backgroundColor: C.card }} />
        <View style={{ flexDirection: 'row', gap: S.s, marginTop: S.m }}>
          {current ? <View style={{ flex: 1 }}><Button dark={false} label={t('Tirar etiqueta')} onPress={() => onSave(null)} /></View> : null}
          <View style={{ flex: 1 }}><Button label={t('Salvar')} onPress={() => onSave(text.trim() || null)} /></View>
        </View>
      </View>
    </Modal>
  )
}


/** Uma posição, no jeito das carteiras: ícone, símbolo, preço e variação; à direita, o que você recebe e quanto tem. */
function Row({ p, onPress, spark }: { p: Position; onPress: () => void; spark?: number[] }) {
  const lost = p.impact > 0.02
  const ch = Math.round(p.h24 * 100) / 100
  const qty = p.amount >= 1000 ? p.amount.toLocaleString(loc(), { maximumFractionDigits: 0 }) : p.amount >= 0.0001 ? p.amount.toLocaleString(loc(), { maximumFractionDigits: 4 }) : '< ' + (0.0001).toLocaleString(loc())
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }}>
      <SparkBg data={spark} up={ch ? ch > 0 : undefined} />
      <TokenIcon uri={p.img} label={p.symbol} size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 16, color: C.ink }} numberOfLines={1}>{p.symbol}</Text>
          {p.isPump ? <Tag text="PUMP.FUN" color={C.purple} /> : null}
        </View>
        <Text style={{ fontFamily: F.mono, fontSize: 12.5, color: C.body, marginTop: 1 }} numberOfLines={1}>
          {p.price > 0 ? priceTxt(p.price) : '—'}
          {ch ? <Text style={{ color: ch > 0 ? C.green : C.red }}>{`  ${ch > 0 ? '▲' : '▼'} ${Math.abs(ch).toLocaleString(loc(), { maximumFractionDigits: 2 })}%`}</Text> : null}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: F.monoBold, fontSize: 15.5, color: C.ink }}>{usd(p.exitUsd, p.exitUsd < 100 ? 2 : 0)}</Text>
        {lost ? (
          <Text style={{ fontFamily: F.mono, fontSize: 11.5, color: C.red, marginTop: 1 }}>
            <Text style={{ textDecorationLine: 'line-through' }}>{usd(p.shownUsd, p.shownUsd < 100 ? 2 : 0)}</Text> −{pct(p.impact, p.impact < 0.1 ? 1 : 0)}
          </Text>
        ) : (
          <Text style={{ fontFamily: F.mono, fontSize: 11.5, color: C.mute, marginTop: 1 }} numberOfLines={1}>{qty}</Text>
        )}
      </View>
    </Pressable>
  )
}

/** Preço com 4 dígitos que contam: US$ 0,003418, US$ 1.457,24. */
const priceTxt = (v: number) => (v >= 1 ? usd(v, 2) : usd(1, 0).replace(/[\d.,]+/, v.toLocaleString(loc(), { maximumSignificantDigits: 4 })))


/** Escolher qual carteira ver: as do dossiê, ou colar qualquer endereço (só leitura). */
function Picker({ visible, wallets, onClose, onPick, onSignIn }: { visible: boolean; wallets: DossieWallet[]; onClose: () => void; onPick: (a: string) => void; onSignIn: () => void }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const valid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text.trim())
  const [checking, setChecking] = useState(false)
  // Só Solana. E se colaram o endereço de um token, avisa em vez de abrir uma "carteira" vazia.
  const see = async () => {
    const a = text.trim()
    if (!valid) return setErr(t('Endereço inválido. Cole um endereço de carteira da Solana.'))
    setChecking(true)
    const tok = await cg<any>(`/onchain/networks/solana/tokens/${a}/info`).catch(() => null)
    setChecking(false)
    const sym = tok?.data?.attributes?.symbol
    if (sym) return setErr(t('Este endereço é do token {s}, não de uma carteira.', { s: tick(String(sym)) }))
    onPick(a)
  }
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
            setText(pasted(v))
            setErr('')
          }}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={t('Endereço da carteira')}
          placeholderTextColor={C.mute}
          style={{ marginTop: 6, borderWidth: 1, borderColor: C.ink, borderRadius: 14, padding: 12, fontFamily: F.mono, fontSize: 13, color: C.ink, backgroundColor: C.card }}
        />
        {err ? <Body size={12} color={C.red} style={{ marginTop: 6 }}>{err}</Body> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Button flex dark={false} label={checking ? t('Conferindo…') : t('Ver esta carteira')} onPress={see} />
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
