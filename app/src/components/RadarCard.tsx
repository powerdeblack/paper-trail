/** Pistas quentes do radar (atualiza a cada 5 min): as 3 primeiras e os atalhos para o ranking. */
import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { useAsync } from '../lib/data'
import { t } from '../lib/i18n'
import { fetchRadar } from '../lib/radar'
import { C, S, TS } from '../theme'
import { ClueRow } from './RadarList'
import { Anchor } from './Sections'
import { Link, Mono, Stamp } from './ui'

export function RadarCard() {
  const router = useRouter()
  const radar = useAsync(() => fetchRadar(), [])
  if (!radar.data?.clues.length) return null
  return (
    <View style={{ marginTop: S.l + 4, marginBottom: S.s }}>
      <Anchor id="radar" label={t('Radar')} sub={t('Pools novas e liquidez se mexendo agora')} />
      <View style={{ position: 'absolute', right: 10, top: -14, zIndex: 2, backgroundColor: C.paper, paddingHorizontal: 4 }}>
        <Stamp text={t('PISTAS QUENTES')} rotate={3} />
      </View>
      <View style={{ borderWidth: 1.5, borderColor: C.ink, borderRightWidth: 3.5, borderBottomWidth: 3.5, borderRadius: 20, backgroundColor: C.card, paddingHorizontal: S.m, paddingTop: S.m }}>
        <Mono size={TS.label} color={C.ink} style={{ letterSpacing: 1 }}>● {t('RADAR · ATUALIZA A CADA 5 MIN')}</Mono>
        {radar.data.clues.slice(0, 3).map((c, i) => (
          <ClueRow key={c.id} c={c} rank={i + 1} />
        ))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.l }}>
          <Link label={t('Ver o ranking completo')} onPress={() => router.push('/radar')} style={{ marginVertical: S.xs }} />
          <Link label={t('Tokens quentes do dia')} onPress={() => router.push({ pathname: '/radar', params: { tab: 'hot' } })} style={{ marginVertical: S.xs }} />
        </View>
      </View>
    </View>
  )
}
