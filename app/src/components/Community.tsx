/**
 * Etiquetas da comunidade num token ou numa carteira: tocar marca (ou desmarca) a sua.
 * Lista fixa, sem texto livre: ninguém escreve acusações aqui. Só as contagens são públicas.
 */
import { useState } from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useCommunity } from '../lib/community'
import { t, tp } from '../lib/i18n'
import { C, F, S, TS } from '../theme'
import { Mono, Tap } from './ui'

const ORANGE = '#B5651D'
export const TOKEN_TAGS = () => [
  { id: 'scam', label: t('Golpe confirmado'), color: C.red },
  { id: 'fakevol', label: t('Volume falso'), color: ORANGE },
  { id: 'devgone', label: t('Criador sumiu'), color: C.gold },
  { id: 'real', label: t('Comunidade real'), color: C.green },
  { id: 'active', label: t('Projeto ativo'), color: C.green },
]
export const WALLET_TAGS = () => [
  { id: 'dumper', label: t('Criador que vende'), color: C.red },
  { id: 'scammer', label: t('Golpista'), color: C.red },
  { id: 'volbot', label: t('Robô de volume'), color: ORANGE },
  { id: 'flipper', label: t('Entra cedo e sai'), color: C.gold },
  { id: 'whale', label: t('Baleia'), color: C.ink },
]

/**
 * Nota da comunidade (0–100) a partir das etiquetas: positivas (comunidade real, projeto ativo) contra
 * negativas (golpe, volume falso, criador sumiu). Suavizada (+1/+2) para poucos votos não darem 0 ou 100.
 * Só aparece com 3 votos ou mais.
 */
export function communityScore(tags: Record<string, number> | undefined) {
  const g = (k: string) => tags?.[k] ?? 0
  const pos = g('real') + g('active')
  const neg = g('scam') * 1.5 + g('fakevol') + g('devgone')
  const votes = pos + g('scam') + g('fakevol') + g('devgone')
  return { votes, score: Math.round((100 * (pos + 1)) / (pos + neg + 2)) }
}

/** Voto de quem tem Seeker (conferido pelo servidor) vale 3: um aparelho é bem mais difícil de multiplicar que uma carteira. */
export const SEEKER_WEIGHT = 3
export function weighted(c: { tags: Record<string, number>; seeker?: Record<string, number> } | null | undefined): Record<string, number> {
  const out: Record<string, number> = { ...(c?.tags ?? {}) }
  for (const [k, v] of Object.entries(c?.seeker ?? {})) out[k] = (out[k] ?? 0) + v * (SEEKER_WEIGHT - 1)
  return out
}

export function CommunityTags({ target, kind, compact }: { target: string; kind: 'token' | 'wallet'; compact?: boolean }) {
  const router = useRouter()
  const cm = useCommunity([target])
  const [need, setNeed] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!cm.on) return null
  const c = cm.count(target)
  const my = cm.mine(target)
  const tags = kind === 'token' ? TOKEN_TAGS() : WALLET_TAGS()
  const w = weighted(c)
  const total = c ? Object.values(c.tags).reduce((a, b) => a + b, 0) : 0
  const seekers = c?.seeker ? Object.values(c.seeker).reduce((a, b) => a + b, 0) : 0
  const top = c ? tags.map((x) => ({ ...x, n: w[x.id] ?? 0 })).sort((a, b) => b.n - a.n)[0] : null

  const press = async (id: string) => {
    if (busy) return
    setBusy(true)
    const r = await cm.vote(target, id)
    setBusy(false)
    setNeed(r === 'signin')
  }

  return (
    <View style={compact ? { marginTop: S.s } : { marginTop: S.m, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: S.m }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Mono size={TS.label} color={C.ink} bold style={{ letterSpacing: 1 }}>{compact ? t('COMUNIDADE') : t('O QUE A COMUNIDADE DIZ')}</Mono>
        {kind === 'token' && c && c.watch >= 2 ? <Mono size={TS.label} color={C.ink}>👁 {t('{n} DE OLHO', { n: c.watch })}</Mono> : null}
      </View>
      {kind === 'token' && !compact ? (() => {
        const sc = communityScore(w)
        const col = sc.score >= 60 ? C.green : sc.score >= 40 ? C.gold : C.red
        return sc.votes >= 3 ? (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s, marginTop: 4 }}>
            <Text style={{ fontFamily: F.serif, fontSize: 32, color: col }}>{sc.score}</Text>
            <Mono size={10.5}>/ 100 · {t('NOTA DA COMUNIDADE')} · {tp(sc.votes, '{n} VOTO', '{n} VOTOS')}</Mono>
          </View>
        ) : (
          <Mono size={10.5} style={{ marginTop: 4 }}>{t('NOTA DA COMUNIDADE: APARECE COM 3 VOTOS ({n} ATÉ AGORA)', { n: sc.votes })}</Mono>
        )
      })() : null}
      {!compact ? (
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, marginTop: 2 }}>
          {total >= 2 && top && top.n > 0
            ? tp(total, '{n} investigador marcou', '{n} investigadores marcaram') + (seekers ? ' · ' + tp(seekers, '✓ {n} com aparelho Seeker', '✓ {n} com aparelho Seeker') : '') + ' · ' + t('mais votado: {l} ({k})', { l: top.label, k: top.n })
            : kind === 'token'
              ? t('Poucas marcações ainda. A sua marcação ajuda o próximo investigador a não cair.')
              : t('Poucas marcações ainda. Se você sabe quem é, marque.')}
        </Text>
      ) : null}
      {!compact ? <Mono size={10} color={C.gold} bold style={{ marginTop: 2 }}>{t('+10 EXP POR MARCAÇÃO · +25 SE ELA VIRAR A OPINIÃO DA MAIORIA')}</Mono> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: S.s }}>
        {tags.map((x) => {
          const on = my === x.id
          const n = c?.tags[x.id] ?? 0
          const sk = c?.seeker?.[x.id] ?? 0
          return (
            <Tap key={x.id} onPress={() => press(x.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${x.label}${n ? `, ${n}` : ''}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: compact ? 4 : 6, borderRadius: 14, borderWidth: 1.5, borderColor: x.color, backgroundColor: on ? x.color : 'transparent' }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: compact ? 11.5 : 12.5, color: on ? C.paper : x.color }}>{x.label}</Text>
              {n ? <Text style={{ fontFamily: F.monoBold, fontSize: compact ? 11 : 12, color: on ? C.paper : x.color }}>{n}{sk ? ` · ✓${sk}` : ''}</Text> : null}
            </Tap>
          )
        })}
      </View>
      {need || (cm.signed === false && !compact) ? (
        <Tap onPress={() => router.push('/perfil')} style={{ marginTop: 6 }}>
          <Text style={{ fontFamily: F.sans, fontSize: 12, color: need ? C.red : C.mute }}>
            {t('Para marcar, entre com a sua carteira no Perfil. Uma carteira, um voto.')} <Text style={{ textDecorationLine: 'underline' }}>{t('Entrar')} ›</Text>
          </Text>
        </Tap>
      ) : !compact ? (
        <Mono size={9.5} style={{ marginTop: 6 }}>{t('UMA CARTEIRA, UM VOTO · ✓ VOTO DE QUEM TEM UM CELULAR SEEKER VALE 3 (O SERVIDOR CONFERE O TOKEN GÊNESIS NA REDE) · SÓ A CONTAGEM É PÚBLICA · TOQUE DE NOVO PARA TIRAR')}</Mono>
      ) : null}
    </View>
  )
}
