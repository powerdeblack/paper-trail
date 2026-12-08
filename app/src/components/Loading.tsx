/**
 * Tela de carregamento com a marca do Paper Trail: o fio vermelho corre do alfinete até a foto da pista, o alfinete pulsa,
 * e embaixo uma linha curta do que está sendo lido. Substitui a rodinha nas telas grandes.
 */
import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { t } from '../lib/i18n'
import { C, F } from '../theme'
import { Mark, THREAD } from './Logo'

const APath = Animated.createAnimatedComponent(Path)
const ACircle = Animated.createAnimatedComponent(Circle)
const LEN = 420

export function Loading({ size = 64, style, lines }: { size?: number; style?: StyleProp<ViewStyle>; lines?: string[] }) {
  const v = useRef(new Animated.Value(0)).current
  const msgs = lines ?? [t('Seguindo o rastro…'), t('Lendo a cadeia…'), t('Juntando as pistas…')]
  const [i, setI] = useState(0)
  useEffect(() => {
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }))
    a.start()
    const tm = setInterval(() => setI((n) => n + 1), 1600)
    return () => { a.stop(); clearInterval(tm) }
  }, [v])
  // 0 → 0,6: o traço aparece; 0,6 → 1: segura e some para recomeçar.
  const off = v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [LEN, 0, 0] })
  const op = v.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0.15] })
  const pin = v.interpolate({ inputRange: [0, 0.5, 0.6, 0.75, 1], outputRange: [56, 56, 72, 56, 56] })
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center', paddingVertical: 28 }, style]} accessibilityRole="progressbar" accessibilityLabel={t('Carregando')}>
      <Svg width={size} height={size} viewBox="0 0 1024 1024">
        <Rect width={1024} height={1024} rx={240} fill="#1B1A16" />
        <Mark thread={false} />
        <APath d={THREAD} fill="none" stroke="#D62828" strokeWidth={20} strokeLinecap="round" strokeDasharray={`${LEN} ${LEN}`} strokeDashoffset={off as any} strokeOpacity={op as any} />
        <ACircle cx={520} cy={415} r={pin as any} fill="#D62828" />
        <Circle cx={502} cy={397} r={15} fill="#F6C3B8" />
      </Svg>
      <Text style={{ marginTop: 12, fontFamily: F.mono, fontSize: 11, letterSpacing: 1.2, color: C.mute }}>{msgs[i % msgs.length].toLocaleUpperCase()}</Text>
    </View>
  )
}
