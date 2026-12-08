import { useRouter } from 'expo-router'
import { Cover } from '../../components/Cover'
import { Anchor, SectionScroll } from '../../components/Sections'
import { ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Body, Card, Chevron, TapCard, Foot, Mono, SectionHead, Tag } from '../../components/ui'
import { short } from '../../lib/analysis'
import { useProfile } from '../../lib/profile'
import { Star } from '../../components/Star'
import { TokenSearch } from '../../components/TokenSearch'
import { Categories } from '../../components/Categories'
import { CreatorWatch } from '../../components/CreatorWatch'
import { RadarCard } from '../../components/RadarCard'
import { SparkBg } from '../../components/SparkBg'
import { useSparks } from '../../lib/data'
import { C, F, S, TS } from '../../theme'
import { t } from '../../lib/i18n'


export default function RaioX() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { profile } = useProfile()
  const stars = profile.stars ?? []
  const sparks = useSparks(stars.map((s) => s.address))
  const open = (address: string) => router.push({ pathname: '/token/[addr]', params: { addr: address } })

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <SectionScroll contentContainerStyle={{ paddingTop: S.s, paddingHorizontal: S.xl - 4, paddingBottom: S.xl }} keyboardShouldPersistTaps="handled">
        <Anchor id="search" label={t('Busca')} sub={t('Ache qualquer token da Solana')} />
        <Cover name="mercado" top={S.xs} />
        <Text style={{ fontFamily: F.serif, fontSize: TS.h1, color: C.ink, letterSpacing: -0.5 }}>{t("Mercado")}</Text>
        <Body style={{ marginTop: S.xs }}>{t("O que esquenta e o que esfria na Solana.")}</Body>

        <View style={{ marginTop: S.m }}>
          <TokenSearch onPick={open}>
          <>
            <Categories onPick={open} middle={<RadarCard />} />
            <Anchor id="saved" label={t('Meus tokens')} sub={t('Os tokens que você acompanha')} />
            <SectionHead title={t('MEUS TOKENS')} right={stars.length ? `★ ${stars.length}` : undefined} />
            {stars.length ? (
              stars.map((tk) => (
                <TapCard key={tk.address} onPress={() => open(tk.address)} style={{ marginBottom: S.s, flexDirection: 'row', alignItems: 'center', gap: S.s, overflow: 'hidden' }}>
                  <SparkBg data={sparks[tk.address]} />
                  <Star address={tk.address} symbol={tk.symbol} name={tk.name} size={22} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <Text style={{ fontFamily: F.serifSemi, fontSize: 20, color: C.ink }}>{tk.symbol}</Text>
                      {tk.address.endsWith('pump') ? <Tag text="PUMP.FUN" color={C.purple} /> : null}
                    </View>
                    <Mono size={TS.label}>{short(tk.address)}{tk.name ? ` · ${tk.name}` : ''}</Mono>
                    {tk.note ? <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.body, fontStyle: 'italic', marginTop: 2 }} numberOfLines={2}>“{tk.note}”</Text> : null}
                  </View>
                  <Chevron />
                </TapCard>
              ))
            ) : (
              <Card>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>☆ {t('Nenhum token salvo ainda')}</Text>
                <Body size={TS.small} style={{ marginTop: 4 }}>{t('Busque um token acima, confira o retrato dele e toque na estrela para guardá-lo aqui.')}</Body>
              </Card>
            )}
            <CreatorWatch />
          </>
          </TokenSearch>
        </View>
        <Foot>{t("DADOS: COINGECKO · NÃO É RECOMENDAÇÃO DE INVESTIMENTO")}</Foot>
      </SectionScroll>
    </View>
  )
}
