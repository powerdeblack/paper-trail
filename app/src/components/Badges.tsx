/**
 * Insígnias por nível de interação. Cada uma tem 3 níveis (I, II, III) e a soma dos níveis dá a patente.
 * Tudo calculado do que a pessoa já fez no app: nada de pontos inventados nem de ranking público.
 * Formas da Bauhaus, como o logo: círculo, triângulo, quadrado, meia-lua, losango e anel.
 */
import { Text, View } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { useMyVotes } from '../lib/community'
import { t } from '../lib/i18n'
import { useProfile } from '../lib/profile'
import { useStats } from '../lib/stats'
import { C, F, S } from '../theme'
import { Mono, SectionHead } from './ui'

const RED = '#D62828'
const YELLOW = '#F2C12E'
const BLUE = '#1D4E89'
const INK = '#1B1A16'
const OFF = '#D9D1C2'

type Shape = 'circle' | 'triangle' | 'square' | 'half' | 'diamond' | 'ring'
type B = { id: string; name: string; what: string; n: number; steps: [number, number, number]; shape: Shape; color: string }
type Special = { id: string; name: string; what: string; on: boolean; shape: Shape; color: string }

function Medal({ shape, color, level, size = 52 }: { shape: Shape; color: string; level: number; size?: number }) {
  const fill = level >= 2 ? color : 'none'
  const stroke = level ? color : OFF
  const sw = level >= 2 ? 0 : 5
  const g = (() => {
    switch (shape) {
      case 'circle':
        return <Circle cx={50} cy={50} r={30} fill={fill} stroke={stroke} strokeWidth={sw} />
      case 'triangle':
        return <Path d="M50,18 L84,80 L16,80 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
      case 'square':
        return <Rect x={22} y={22} width={56} height={56} fill={fill} stroke={stroke} strokeWidth={sw} />
      case 'half':
        return <Path d="M18,62 A32,32 0 0 1 82,62 Z" fill={fill} stroke={stroke} strokeWidth={sw} />
      case 'diamond':
        return <Path d="M50,16 L84,50 L50,84 L16,50 Z" fill={fill} stroke={stroke} strokeWidth={sw} />
      case 'ring':
        return <Circle cx={50} cy={50} r={26} fill="none" stroke={stroke} strokeWidth={level >= 2 ? 14 : 5} />
    }
  })()
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect x={2} y={2} width={96} height={96} rx={18} fill={level >= 3 ? INK : '#FBF8F1'} stroke={level ? INK : OFF} strokeWidth={3} />
      {g}
    </Svg>
  )
}

const RANKS = () => [
  { min: 0, name: t('Novato') },
  { min: 50, name: t('Farejador') },
  { min: 200, name: t('Detetive') },
  { min: 600, name: t('Perito') },
  { min: 1500, name: t('Inspetor-chefe') },
]
/** EXP por ação. Contribuir com a comunidade vale mais que consumir; acertar com a maioria vale mais ainda. */
const XP = { open: 2, star: 3, note: 5, follow: 3, vote: 10, agreed: 25, share: 8, level: 20, special: 50 }

export function Badges({ member, seeker, signed }: { member: number | null; seeker: number | null; signed: boolean }) {
  const { profile } = useProfile()
  const stats = useStats()
  const { n: votes, agreed } = useMyVotes()
  const stars = profile.stars ?? []
  const notes = stars.filter((s) => s.note).length + Object.keys(profile.notes ?? {}).length
  const list: B[] = [
    { id: 'open', name: t('Investigador'), what: t('tokens investigados'), n: stats.opened.length, steps: [5, 25, 100], shape: 'circle', color: RED },
    { id: 'star', name: t('Arquivista'), what: t('casos salvos'), n: stars.length, steps: [1, 10, 30], shape: 'square', color: BLUE },
    { id: 'note', name: t('Escrivão'), what: t('anotações e carteiras apontadas'), n: notes, steps: [1, 10, 30], shape: 'triangle', color: YELLOW },
    { id: 'follow', name: t('Sombra'), what: t('carteiras seguidas'), n: profile.follows.length, steps: [1, 5, 15], shape: 'half', color: BLUE },
    { id: 'vote', name: t('Voz da comunidade'), what: t('marcações na comunidade'), n: votes, steps: [1, 10, 50], shape: 'diamond', color: RED },
    { id: 'share', name: t('Megafone'), what: t('trilhas compartilhadas no X'), n: stats.shares, steps: [1, 5, 20], shape: 'ring', color: YELLOW },
  ]
  const lvl = (b: B) => b.steps.filter((s) => b.n >= s).length
  const specials: Special[] = [
    { id: 'signed', name: t('Identificado'), what: t('entrou assinando com a carteira'), on: signed, shape: 'square', color: INK },
    { id: 'founder', name: t('Fundador'), what: t('investigador entre os 500 primeiros'), on: !!member && member <= 500, shape: 'circle', color: YELLOW },
    { id: 'seeker', name: 'Seeker', what: t('tem o Token Gênesis do Seeker'), on: !!seeker, shape: 'triangle', color: '#6A4BC4' },
  ]
  const levels = list.reduce((s, b) => s + lvl(b), 0)
  const parts = [
    { k: t('marcações na comunidade'), v: votes * XP.vote },
    { k: t('marcações que viraram a opinião da maioria'), v: agreed * XP.agreed },
    { k: t('anotações e carteiras apontadas'), v: notes * XP.note },
    { k: t('trilhas compartilhadas no X'), v: stats.shares * XP.share },
    { k: t('tokens investigados'), v: stats.opened.length * XP.open },
    { k: t('casos salvos'), v: stars.length * XP.star },
    { k: t('carteiras seguidas'), v: profile.follows.length * XP.follow },
    { k: t('níveis de insígnia'), v: levels * XP.level + specials.filter((x) => x.on).length * XP.special },
  ].filter((x) => x.v > 0)
  const total = parts.reduce((s, x) => s + x.v, 0)
  const ranks = RANKS()
  const rank = [...ranks].reverse().find((r) => total >= r.min)!
  const next = ranks.find((r) => r.min > total)
  const from = rank.min
  const to = next?.min ?? total

  return (
    <View style={{ marginBottom: S.l }}>
      <SectionHead title={t('INSÍGNIAS')} right={`${total.toLocaleString()} EXP`} />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s }}>
        <Text style={{ fontFamily: F.serif, fontSize: 22, color: C.ink }}>{rank.name}</Text>
        {next ? <Mono size={10.5}>{t('FALTAM {n} EXP PARA {r}', { n: next.min - total, r: next.name.toUpperCase() })}</Mono> : <Mono size={10.5} color={C.green} bold>{t('PATENTE MÁXIMA')}</Mono>}
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line, marginTop: 6, overflow: 'hidden' }}>
        <View style={{ height: 6, backgroundColor: C.ink, width: `${to > from ? Math.min(100, ((total - from) / (to - from)) * 100) : 100}%` }} />
      </View>
      {parts.length ? (
        <Mono size={10} style={{ marginTop: 4 }}>{parts.slice(0, 4).map((x) => `+${x.v} ${x.k}`).join(' · ').toUpperCase()}</Mono>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: S.m, rowGap: S.m }}>
        {list.map((b) => {
          const l = lvl(b)
          const goal = b.steps[Math.min(l, 2)]
          return (
            <View key={b.id} style={{ width: '33.33%', alignItems: 'center', paddingHorizontal: 4 }} accessible accessibilityLabel={`${b.name}, ${t('nível {n} de 3', { n: l })}`}>
              <Medal shape={b.shape} color={b.color} level={l} />
              <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: l ? C.ink : C.mute, marginTop: 4, textAlign: 'center' }} numberOfLines={1}>{b.name}{l ? ' ' + ['I', 'II', 'III'][l - 1] : ''}</Text>
              <Mono size={9.5} style={{ textAlign: 'center' }}>{l === 3 ? `${b.n} ${b.what}` : `${b.n}/${goal} ${b.what}`}</Mono>
            </View>
          )
        })}
        {specials.map((x) => (
          <View key={x.id} style={{ width: '33.33%', alignItems: 'center', paddingHorizontal: 4 }} accessible accessibilityLabel={x.name}>
            <Medal shape={x.shape} color={x.color} level={x.on ? 3 : 0} />
            <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: x.on ? C.ink : C.mute, marginTop: 4, textAlign: 'center' }} numberOfLines={1}>{x.name}</Text>
            <Mono size={9.5} style={{ textAlign: 'center' }}>{x.what}</Mono>
          </View>
        ))}
      </View>
      <Mono size={9.5} style={{ marginTop: S.m }}>{t('EXP: MARCAR NA COMUNIDADE +10, MARCAÇÃO QUE VIRA OPINIÃO DA MAIORIA +25, ANOTAR +5, COMPARTILHAR +8, INVESTIGAR +2, CADA NÍVEL DE INSÍGNIA +20. CADA INSÍGNIA TEM 3 NÍVEIS: CONTORNO, CHEIA, FUNDO PRETO.')}</Mono>
    </View>
  )
}
