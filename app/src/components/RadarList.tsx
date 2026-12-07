import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { t } from '../lib/i18n'
import { describe, tagOf, type Clue } from '../lib/radar'
import { C, F, S, TS } from '../theme'
import { Chevron, FATO, CALC, Mono, Tag, Tap } from './ui'

const COLOR = { green: C.green, red: C.red, purple: C.purple, orange: '#B5651D' } as const

export function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000))
  return m < 1 ? t('agora') : m < 60 ? t('há {n} min', { n: m }) : t('há {n} h', { n: Math.round(m / 60) })
}

/** Uma linha do ranking: posição, calor, selo do padrão, o que aconteceu e os números. Tocar segue o token. */
export function ClueRow({ c, rank }: { c: Clue; rank: number }) {
  const router = useRouter()
  const d = describe(c)
  const col = COLOR[d.color]
  return (
    <Tap onPress={() => router.push({ pathname: '/pistas', params: { token: c.token } })} accessibilityRole="button" accessibilityLabel={d.title}
      style={{ flexDirection: 'row', gap: S.m, paddingVertical: S.m, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
      <View style={{ alignItems: 'center', width: 34 }}>
        <Text style={{ fontFamily: F.serif, fontSize: 22, color: rank <= 3 ? C.red : C.ink }}>{rank}</Text>
        <View style={{ width: 6, height: 32, backgroundColor: C.line, borderRadius: 3, marginTop: 2, justifyContent: 'flex-end' }} accessibilityLabel={t('calor {n} de 100', { n: c.score })}>
          <View style={{ height: `${Math.max(8, c.score)}%`, backgroundColor: col, borderRadius: 3 }} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
          <Tag text={d.tag} color={col} />
          {(c.also ?? []).map((k) => (
            <Tag key={k} text={tagOf(k)} color={C.mute} />
          ))}
          <Mono size={TS.label}>{ago(c.seenAt)} · {c.dex.toUpperCase()}</Mono>
        </View>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink, marginTop: 4 }}>{d.title}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: 2 }}>
          <Text style={{ color: C.green }}>{FATO} </Text>
          {d.fact}
        </Text>
        <Mono size={9.5} style={{ marginTop: 2 }}>{CALC} {t('PADRÃO DETECTADO PELO RADAR DO PAPER TRAIL · CALOR {n}', { n: c.score })}</Mono>
      </View>
      <View style={{ justifyContent: 'center' }}>
        <Chevron />
      </View>
    </Tap>
  )
}
