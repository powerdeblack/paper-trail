/**
 * Tela de carregamento com a marca do Paper Trail: o P vai sendo traçado (o rastro), o alfinete vermelho pulsa,
 * e embaixo uma linha curta do que está sendo lido. Substitui a rodinha nas telas grandes.
 */
import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { t } from '../lib/i18n'
import { C, F } from '../theme'

const APath = Animated.createAnimatedComponent(Path)
const ACircle = Animated.createAnimatedComponent(Circle)
const P = 'M330,860 V200 H560 A170,170 0 0 1 560,540 H330'
const LEN = 1700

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
  const pin = v.interpolate({ inputRange: [0, 0.5, 0.6, 0.75, 1], outputRange: [40, 40, 78, 60, 60] })
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center', paddingVertical: 28 }, style]} accessibilityRole="progressbar" accessibilityLabel={t('Carregando')}>
      <Svg width={size} height={size} viewBox="0 0 1024 1024">
        <Rect width={1024} height={1024} rx={220} fill="#1B1A16" />
        <Path d={P} fill="none" stroke="#EFE8D8" strokeOpacity={0.12} strokeWidth={110} />
        <APath d={P} fill="none" stroke="#EFE8D8" strokeWidth={110} strokeDasharray={`${LEN} ${LEN}`} strokeDashoffset={off as any} strokeOpacity={op as any} />
        <ACircle cx={560} cy={370} r={pin as any} fill="#D62828" />
        <Path d="M640,700 L880,780 L700,900 Z" fill="#F2C12E" />
        <Rect x={140} y={140} width={80} height={80} fill="#1D4E89" />
      </Svg>
      <Text style={{ marginTop: 12, fontFamily: F.mono, fontSize: 11, letterSpacing: 1.2, color: C.mute }}>{msgs[i % msgs.length].toLocaleUpperCase()}</Text>
    </View>
  )
}
