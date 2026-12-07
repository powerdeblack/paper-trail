import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ClueRow, ago } from '../components/RadarList'
import { Body, CALC, Foot, Mono, SectionHead, Tag, Tap } from '../components/ui'
import { t } from '../lib/i18n'
import { fetchRadar, RULES, type Radar } from '../lib/radar'
import { C, F, S, TS } from '../theme'

const REFRESH_S = 60

/** O robô radar: ranking das pistas quentes, atualizado sozinho enquanto a tela está aberta. */
export default function RadarScreen() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const [r, setR] = useState<Radar | null>(null)
  const [err, setErr] = useState('')

  useFocusEffect(
    useCallback(() => {
      let live = true
      const load = () =>
        fetchRadar()
          .then((x) => live && (setR(x), setErr('')))
          .catch((e) => live && setErr(String(e?.message ?? e)))
      load()
      const id = setInterval(load, REFRESH_S * 1000)
      return () => {
        live = false
        clearInterval(id)
      }
    }, []),
  )

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + S.s, paddingHorizontal: S.xl - 4, paddingBottom: S.xl }}>
        <Tap onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Voltar')} hitSlop={10} style={{ alignSelf: 'flex-start', height: 36, justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.ink }}>‹ {t('Voltar')}</Text>
        </Tap>
        <Text style={{ fontFamily: F.serif, fontSize: TS.h1, color: C.ink, letterSpacing: -0.5 }}>{t('Radar')}</Text>
        <Body style={{ marginTop: S.xs }}>
          {t('O radar lê as pools novas e as mais negociadas da Solana na CoinGecko a cada 5 minutos, compara com a leitura anterior e ranqueia os padrões mais quentes.')}
        </Body>
        {r ? (
          <View style={{ flexDirection: 'row', gap: S.l, marginTop: S.m }}>
            <Mono size={TS.label} color={C.ink}>● {t('ÚLTIMA LEITURA {a}', { a: ago(r.at).toUpperCase() })}</Mono>
            <Mono size={TS.label}>{t('{n} POOLS LIDAS', { n: r.scanned })}</Mono>
          </View>
        ) : null}

        <SectionHead title={t('PISTAS QUENTES')} right={r ? String(r.clues.length) : undefined} />
        {!r && !err ? <ActivityIndicator color={C.ink} style={{ marginTop: S.l }} /> : null}
        {err ? <Body color={C.red}>{err}</Body> : null}
        {r && r.clues.length === 0 ? <Body color={C.mute}>{t('Nenhum padrão disparou nas últimas horas. O radar continua olhando.')}</Body> : null}
        {r?.clues.map((c, i) => <ClueRow key={c.id} c={c} rank={i + 1} />)}

        <SectionHead title={t('COMO O RADAR DECIDE')} right={`${CALC} PAPER TRAIL`} />
        {RULES.map((x) => (
          <View key={x.tag} style={{ flexDirection: 'row', gap: S.m, paddingVertical: 6 }}>
            <View style={{ width: 82 }}>
              <Tag text={t(x.tag)} color={C.ink} />
            </View>
            <Text style={{ flex: 1, fontFamily: F.sans, fontSize: 13, color: C.body }}>{t(x.rule)}</Text>
          </View>
        ))}
        <Body size={12} color={C.mute} style={{ marginTop: S.s }}>
          {t('O calor junta o tamanho do sinal e o quanto ele é recente: uma pista não confirmada perde metade do calor a cada 2 horas. Padrão não é prova: é um lugar para olhar.')}
        </Body>
        <Foot>{t('POOLS, LIQUIDEZ, VOLUME E COMPRADORES: COINGECKO · PADRÕES E CALOR: CALCULADOS PELO PAPER TRAIL · NÃO É RECOMENDAÇÃO')}</Foot>
      </ScrollView>
    </View>
  )
}
