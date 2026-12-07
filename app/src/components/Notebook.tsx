/** Caderno: as carteiras que a pessoa apontou (quem ela acha que é cada uma). Os tokens salvos ficam no Mercado. */
import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { short } from '../lib/analysis'
import { t } from '../lib/i18n'
import { useProfile } from '../lib/profile'
import { C, F, S, TS } from '../theme'
import { Body, Chevron, Mono, SectionHead, Tap } from './ui'

export function Notebook() {
  const router = useRouter()
  const { profile } = useProfile()
  const notes = Object.entries(profile.notes ?? {})
  return (
    <>
      <SectionHead title={t('CARTEIRAS APONTADAS')} right={notes.length ? String(notes.length) : undefined} />
      {!notes.length ? (
        <Body size={TS.small} color={C.mute}>{t('Vazio por enquanto. Toque em "Apontar" numa carteira para anotar quem ela é. Os tokens salvos ficam em Mercado › Meus tokens.')}</Body>
      ) : null}
      {notes.map(([a, n]) => (
        <Tap key={a} onPress={() => router.push({ pathname: '/pistas', params: { wallet: a } })} accessibilityRole="button" accessibilityLabel={n.label || short(a)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: S.s, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 14.5, color: C.ink }}>
              <Text style={{ backgroundColor: C.hl }}>✎ {n.label || t('Sem nome')}</Text>
              <Text style={{ fontFamily: F.mono, fontSize: 11.5, color: C.mute }}>  {short(a)}</Text>
            </Text>
            {n.note ? <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.body, fontStyle: 'italic', marginTop: 2 }} numberOfLines={2}>“{n.note}”</Text> : null}
          </View>
          <Chevron />
        </Tap>
      ))}
    </>
  )
}
