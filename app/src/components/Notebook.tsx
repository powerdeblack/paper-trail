/** Caderno de investigação: as carteiras que a pessoa apontou e os tokens que salvou, num lugar só. */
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
  const stars = profile.stars ?? []
  return (
    <>
      <SectionHead title={t('CADERNO DE INVESTIGAÇÃO')} right={`${notes.length} · ★ ${stars.length}`} />
      {!notes.length && !stars.length ? (
        <Body size={TS.small} color={C.mute}>{t('Vazio por enquanto. Toque em "Apontar" numa carteira para anotar quem ela é, e na ★ de um token para guardar o caso.')}</Body>
      ) : null}
      {notes.length ? <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.xs }}>{t('CARTEIRAS APONTADAS')}</Mono> : null}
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
      {stars.length ? <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.m }}>{t('CASOS SALVOS')}</Mono> : null}
      {stars.map((s) => (
        <Tap key={s.address} onPress={() => router.push({ pathname: '/pistas', params: { token: s.address } })} accessibilityRole="button" accessibilityLabel={s.symbol}
          style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: S.s, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
          <Text style={{ fontSize: 16, color: C.gold }}>★</Text>
          <Text style={{ flex: 1, fontFamily: F.sansSemi, fontSize: 14.5, color: C.ink }}>
            {s.symbol}
            <Text style={{ fontFamily: F.mono, fontSize: 11.5, color: C.mute }}>  {short(s.address)}</Text>
            {s.note ? <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.body, fontStyle: 'italic' }}>{'\n'}“{s.note}”</Text> : null}
          </Text>
          <Chevron />
        </Tap>
      ))}
    </>
  )
}
