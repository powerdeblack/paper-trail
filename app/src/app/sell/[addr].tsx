import { useLocalSearchParams, useRouter } from 'expo-router'
import { Loading } from '../../components/Loading'
import { useMemo, useState } from 'react'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import { Tap as Pressable } from '../../components/ui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Body, Button, Card, Foot, Mono } from '../../components/ui'
import { exitValueUsd, pct, qty, short, usd } from '../../lib/analysis'
import { buildSwap, quoteSell, splitAmount } from '../../lib/jupiter'
import { loadWallet, useAsync } from '../../lib/data'
import { useMobileWallet } from '../../lib/wallet'
import { C, F, S, TS } from '../../theme'
import { t } from '../../lib/i18n'
import { safeOpen, txUrl } from '../../lib/links'

type PartState = { status: 'idle' | 'busy' | 'done' | 'error'; sig?: string; msg?: string; outSol?: number }

export default function Sell() {
  const { addr } = useLocalSearchParams<{ addr: string }>()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const mw = useMobileWallet()
  const owner = mw.account?.address as string | undefined
  const w = useAsync(() => (owner ? loadWallet(owner) : Promise.resolve(null)), [owner])
  const bal = w.data?.balances?.find((b) => b.address === addr)
  const [share, setShare] = useState(1)
  const [parts, setParts] = useState(3)
  const [st, setSt] = useState<PartState[]>([])

  const valueUsd = bal ? parseFloat(bal.value_usd ?? '0') * share : 0
  const reserve = bal ? parseFloat(bal.total_reserve_in_usd ?? '0') : 0
  const lossAt = (n: number) => (valueUsd > 0 && reserve > 0 ? 1 - (n * exitValueUsd(valueUsd / n, reserve)) / valueUsd : 0)
  const amounts = useMemo(() => {
    if (!bal?.balance_raw) return []
    const total = (BigInt(bal.balance_raw) * BigInt(Math.round(share * 100))) / 100n
    return total > 0n ? splitAmount(total, parts) : []
  }, [bal?.balance_raw, share, parts])

  const sellPart = async (i: number) => {
    if (!owner) return
    setSt((s) => Object.assign([...s], { [i]: { status: 'busy' } }))
    try {
      const q = await quoteSell(addr, amounts[i])
      const tx = await buildSwap(q, owner)
      const [sig] = (await mw.signAndSendTransaction([tx] as any, 0n)) as any
      setSt((s) => Object.assign([...s], { [i]: { status: 'done', sig: String(sig), outSol: Number(q.outAmount) / 1e9 } }))
    } catch (e: any) {
      setSt((s) => Object.assign([...s], { [i]: { status: 'error', msg: e?.message ?? t('Falhou') } }))
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + S.xs, paddingHorizontal: S.xl - 4, paddingBottom: S.xxl }}>
        <Pressable onPress={() => router.back()} accessibilityLabel={t("Voltar")} style={{ height: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>‹ {t('Voltar')}</Text>
        </Pressable>
        <Mono size={TS.label}>{t("VENDER EM PARTES · VIA JUPITER")}</Mono>
        <Text style={{ fontFamily: F.serif, fontSize: TS.h1, color: C.ink, letterSpacing: -0.6, marginTop: S.xs }}>
          {bal ? t('Vender {s}', { s: bal.symbol }) : t('Vender')}
        </Text>
        <Body style={{ marginTop: S.xs }}>{t("Vender tudo de uma vez empurra o preço contra você. Em partes, cada venda pesa menos no pool.")}</Body>

        {!owner ? (
          <Card style={{ marginTop: S.l }}>
            <Body color={C.ink}>{t("Conecte a carteira que tem o token. O Android mostra as carteiras instaladas (Phantom, Solflare, Seed Vault) e você escolhe.")}</Body>
            <View style={{ marginTop: S.m }}><Button label={t("Conectar carteira")} onPress={() => mw.connect().catch(() => {})} /></View>
          </Card>
        ) : w.loading ? (
          <Loading style={{ marginTop: S.l }} />
        ) : !bal ? (
          <Card style={{ marginTop: S.l }}>
            <Body color={C.ink}>{t('A carteira {w} não tem este token.', { w: short(owner) })}</Body>
          </Card>
        ) : (
          <>
            <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.xl, letterSpacing: 1.2 }}>{t("QUANTO VENDER")}</Mono>
            <Row options={[0.25, 0.5, 1]} value={share} onChange={(v) => { setShare(v); setSt([]) }} label={(v) => (v === 1 ? t('Tudo') : pct(v))} />
            <Body size={TS.small} style={{ marginTop: S.xs }}>
              {qty(parseFloat(bal.balance) * share)} {bal.symbol} · {t('mostrado como {v}', { v: usd(valueUsd, 2) })}
            </Body>

            <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.xl, letterSpacing: 1.2 }}>{t("EM QUANTAS PARTES")}</Mono>
            <Row options={[1, 3, 5]} value={parts} onChange={(v) => { setParts(v); setSt([]) }} label={(v) => (v === 1 ? t('De uma vez') : t('{n} partes', { n: v }))} />
            <View style={{ marginTop: S.s, flexDirection: 'row', gap: S.s }}>
              {[1, 3, 5].map((n) => (
                <View key={n} style={{ flex: 1 }}>
                  <Mono size={9.5}>{n === 1 ? t('DE UMA VEZ') : t('{n} PARTES', { n })}</Mono>
                  <Text style={{ fontFamily: F.monoBold, fontSize: 13, color: n === parts ? C.ink : C.mute }}>{t('perde {p}', { p: lossAt(n) < 0.001 ? '<0,1%' : pct(lossAt(n), 1) })}</Text>
                </View>
              ))}
            </View>

            <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.xl, letterSpacing: 1.2 }}>{t("VENDAS")}</Mono>
            {amounts.map((a, i) => {
              const s = st[i] ?? { status: 'idle' }
              const prevDone = i === 0 || st[i - 1]?.status === 'done'
              return (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, paddingVertical: S.m, borderBottomWidth: 1, borderBottomColor: C.line }}>
                  <Text style={{ fontFamily: F.serif, fontSize: 18, color: C.ink, width: 22 }}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.ink }}>
                      {qty(Number(a) / 10 ** (bal.decimals ?? 0))} {bal.symbol}
                    </Text>
                    {s.status === 'done' ? (
                      <Pressable onPress={() => safeOpen(txUrl('solana', String(s.sig)))}>
                        <Body size={TS.small} color={C.green}>{t('Enviada · ~{q} SOL · ver na Solscan', { q: qty(s.outSol ?? 0) })} ›</Body>
                      </Pressable>
                    ) : s.status === 'error' ? (
                      <Body size={TS.small} color={C.red}>{s.msg}</Body>
                    ) : (
                      <Body size={TS.small} color={C.mute}>{prevDone ? t('pronta para assinar') : t('depois da anterior')}</Body>
                    )}
                  </View>
                  {s.status === 'busy' ? (
                    <ActivityIndicator color={C.ink} />
                  ) : s.status !== 'done' ? (
                    <Pressable disabled={!prevDone} onPress={() => sellPart(i)} style={{ paddingHorizontal: S.m, paddingVertical: S.s, borderRadius: 12, backgroundColor: prevDone ? C.ink : C.line }}>
                      <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.paper }}>{s.status === 'error' ? t('Tentar de novo') : t('Assinar')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              )
            })}
            <Body size={TS.small} color={C.mute} style={{ marginTop: S.m }}>
              {t("Cada parte abre a sua carteira para você conferir e assinar. Espere alguns minutos entre as partes para o pool se recompor.")}
            </Body>
          </>
        )}

        <Pressable onPress={() => safeOpen(`https://jup.ag/swap?sell=${encodeURIComponent(addr)}&buy=So11111111111111111111111111111111111111112`)} style={{ marginTop: S.l }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t("Prefere vender no site da Jupiter? Abrir")} ›</Text>
        </Pressable>
        <Foot coingecko={false}>{t("O PAPER TRAIL NÃO GUARDA SUAS CHAVES · A CARTEIRA ASSINA · ROTA E PREÇO: JUPITER")}</Foot>
      </ScrollView>
    </View>
  )
}

function Row<T extends number>({ options, value, onChange, label }: { options: T[]; value: T; onChange: (v: T) => void; label: (v: T) => string }) {
  return (
    <View style={{ flexDirection: 'row', gap: S.s, marginTop: S.s }}>
      {options.map((o) => {
        const on = o === value
        return (
          <Pressable key={o} onPress={() => onChange(o)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={{ flex: 1, alignItems: 'center', paddingVertical: S.s + 2, borderRadius: 12, borderWidth: 1.5, borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent' }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: on ? C.paper : C.ink }}>{label(o)}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
