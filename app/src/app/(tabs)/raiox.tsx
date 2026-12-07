import { useRouter } from 'expo-router'
import { Anchor, SectionScroll } from '../../components/Sections'
import { ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Body, Card, Chevron, TapCard, Foot, Mono, SectionHead, Tag } from '../../components/ui'
import { short } from '../../lib/analysis'
import { useProfile } from '../../lib/profile'
import { Star } from '../../components/Star'
import { TokenSearch } from '../../components/TokenSearch'
import { Categories } from '../../components/Categories'
import { C, F, S, TS } from '../../theme'
import { t } from '../../lib/i18n'


export default function RaioX() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { profile } = useProfile()
  const stars = profile.stars ?? []
  const open = (address: string) => router.push({ pathname: '/token/[addr]', params: { addr: address } })

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <SectionScroll contentContainerStyle={{ paddingTop: S.s, paddingHorizontal: S.xl - 4, paddingBottom: S.xl }} keyboardShouldPersistTaps="handled">
        <Anchor id="search" label={t('Busca')} />
        <Text style={{ fontFamily: F.serif, fontSize: TS.h1, color: C.ink, letterSpacing: -0.5 }}>{t("Mercado")}</Text>
        <Body style={{ marginTop: S.xs }}>{t("O que está esquentando e esfriando na Solana. Busque um token pelo nome ou cole o endereço do contrato.")}</Body>

        <View style={{ marginTop: S.m }}>
          <TokenSearch onPick={open}>
          <>
            <Categories onPick={open} />
            <Anchor id="saved" label={t('Salvos')} />
            <SectionHead title={t('SEUS TOKENS SALVOS')} right={stars.length ? `★ ${stars.length}` : undefined} />
            {stars.length ? (
              stars.map((tk) => (
                <TapCard key={tk.address} onPress={() => open(tk.address)} style={{ marginBottom: S.s, flexDirection: 'row', alignItems: 'center', gap: S.s }}>
                  <Star address={tk.address} symbol={tk.symbol} name={tk.name} size={22} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <Text style={{ fontFamily: F.serifSemi, fontSize: 20, color: C.ink }}>{tk.symbol}</Text>
                      {tk.address.endsWith('pump') ? <Tag text="PUMP.FUN" color={C.purple} /> : null}
                    </View>
                    <Mono size={TS.label}>{short(tk.address)}{tk.name ? ` · ${tk.name}` : ''}</Mono>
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
          </>
          </TokenSearch>
        </View>
        <Foot>{t("DADOS: COINGECKO · NÃO É RECOMENDAÇÃO DE INVESTIMENTO")}</Foot>
      </SectionScroll>
    </View>
  )
}
