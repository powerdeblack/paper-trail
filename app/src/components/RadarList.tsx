import { useRouter } from 'expo-router'
import { TokenIcon } from './TokenIcon'
import { Text, View } from 'react-native'
import { loc, t } from '../lib/i18n'
import { describe, tagOf, type Clue, type Hot } from '../lib/radar'
import { usdShort } from '../lib/analysis'
import { C, F, S, TS } from '../theme'
import { Chevron, FATO, CALC, Mono, Tag, Tap } from './ui'
import { dexName } from './TokenPeriod'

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
        <View style={{ width: 6, height: 32, backgroundColor: C.line, borderRadius: 6, marginTop: 2, justifyContent: 'flex-end' }} accessibilityLabel={t('calor {n} de 100', { n: c.score })}>
          <View style={{ height: `${Math.max(8, c.score)}%`, backgroundColor: col, borderRadius: 3 }} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
          <Tag text={d.tag} color={col} />
          {(c.also ?? []).map((k) => (
            <Tag key={k} text={tagOf(k)} color={C.mute} />
          ))}
          <Mono size={TS.label}>{ago(c.seenAt)} · {dexName(c.dex).toUpperCase()}</Mono>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <TokenIcon uri={c.img} label={c.name} size={22} />
          <Text style={{ flex: 1, fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>{d.title}</Text>
        </View>
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: 2 }}>
          <Text style={{ color: C.green }}></Text>
          {d.fact}
        </Text>
        {c.twins ? <Mono size={9.5} color={C.red} bold style={{ marginTop: 2 }}>{t('{n} TOKENS DIFERENTES COM ESTE NOME NO RADAR: CONFIRA O ENDEREÇO', { n: c.twins })}</Mono> : null}
        <Mono size={9.5} style={{ marginTop: 2 }}>{t('RADAR DO PAPER TRAIL · CALOR {n}', { n: c.score })}</Mono>
      </View>
      <View style={{ justifyContent: 'center' }}>
        <Chevron />
      </View>
    </Tap>
  )
}

/**
 * Uma linha dos tokens quentes do dia. A posição é a da CoinGecko (tendência de 24 h).
 * Os selos são só contas sobre os números dela: pool nova, giro acima do valor do token, mais vendedores que compradores.
 */
export function HotRow({ h, rank }: { h: Hot; rank: number }) {
  const router = useRouter()
  const sym = h.name.split(' / ')[0]
  const up = h.price24 >= 0
  const ageH = (Date.now() - Date.parse(h.createdAt)) / 3600_000
  const turn = h.cap > 0 ? h.vol24 / h.cap : null
  const tags: { text: string; color: string }[] = []
  if (ageH >= 0 && ageH < 24) tags.push({ text: t('NOVA · {n} H', { n: Math.max(1, Math.round(ageH)) }), color: C.purple })
  if (turn != null && turn >= 1) tags.push({ text: t('GIRO {k}×', { k: turn >= 10 ? Math.round(turn) : turn.toLocaleString(loc(), { maximumFractionDigits: 1 }) }), color: turn >= 10 ? C.red : COLOR.orange })
  if (h.sellers24 > h.buyers24 * 1.2) tags.push({ text: t('MAIS VENDEDORES'), color: C.red })
  return (
    <Tap onPress={() => router.push({ pathname: '/pistas', params: { token: h.token } })} accessibilityRole="button" accessibilityLabel={sym}
      style={{ flexDirection: 'row', gap: S.m, paddingVertical: S.m, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
      <Text style={{ width: 30, fontFamily: F.serif, fontSize: 22, color: rank <= 3 ? C.red : C.ink, textAlign: 'center' }}>{rank}</Text>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.s }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            <TokenIcon uri={h.img} label={sym} size={24} />
            <Text style={{ fontFamily: F.sansSemi, fontSize: 16, color: C.ink, flexShrink: 1 }} numberOfLines={1}>{sym}</Text>
          </View>
          <Text style={{ fontFamily: F.monoBold, fontSize: 14, color: up ? C.green : C.red }}>{up ? '▲' : '▼'} {h.price24 >= 900 ? (1 + h.price24 / 100).toLocaleString(loc(), { maximumFractionDigits: 0 }) + '×' : Math.abs(h.price24).toLocaleString(loc(), { maximumFractionDigits: 0 }) + '%'}</Text>
        </View>
        <Mono size={10.5} style={{ marginTop: 2 }}>
          {t('valor {c} · giro 24 h {v} · liquidez {l}', { c: h.cap ? usdShort(h.cap) : '—', v: usdShort(h.vol24), l: usdShort(h.reserveUsd) })}
        </Mono>
        <Mono size={10.5}>
          {t('{b} compradores · {s} vendedores · {d}', { b: h.buyers24.toLocaleString(loc()), s: h.sellers24.toLocaleString(loc()), d: dexName(h.dex).toUpperCase() })}
        </Mono>
        {tags.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s, marginTop: 4 }}>
            {tags.map((x) => <Tag key={x.text} text={x.text} color={x.color} />)}
          </View>
        ) : null}
      </View>
      <View style={{ justifyContent: 'center' }}>
        <Chevron />
      </View>
    </Tap>
  )
}
