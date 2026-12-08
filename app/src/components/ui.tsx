import { useState } from 'react'
import React from 'react'
import { Pressable, PressableProps, StyleProp, StyleSheet, Text, View, ViewStyle, TextStyle } from 'react-native'
import { C, F } from '../theme'
import { t } from '../lib/i18n'
import { safeOpen } from '../lib/links'

export function Screen({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flex: 1, backgroundColor: C.paper }, style]}>{children}</View>
}

export const T = {
  serif: (size: number, extra?: TextStyle): TextStyle => ({ fontFamily: F.serif, fontSize: size, color: C.ink, letterSpacing: -size * 0.02, ...extra }),
  mono: (size: number, extra?: TextStyle): TextStyle => ({ fontFamily: F.mono, fontSize: size, color: C.ink, ...extra }),
}

/** Rótulos e linhas de detalhe. Antes em fonte mono; agora na DM Sans, um ponto maior, para não cansar a leitura. */
export function Mono({ children, size = 11, color = C.mute, bold, style }: { children: React.ReactNode; size?: number; color?: string; bold?: boolean; style?: TextStyle }) {
  return <Text style={[{ fontFamily: bold ? F.sansBold : F.sansMed, fontSize: size + 1, lineHeight: Math.round((size + 1) * 1.4), color, letterSpacing: 0.3 }, style]}>{children}</Text>
}

export function Body({ children, size = 14, color = C.body, style, bold }: { children: React.ReactNode; size?: number; color?: string; style?: TextStyle; bold?: boolean }) {
  return <Text style={[{ fontFamily: bold ? F.sansSemi : F.sans, fontSize: size, color, lineHeight: size * 1.5 }, style]}>{children}</Text>
}

export function SectionHead({ title, right, first }: { title: string; right?: string; first?: boolean }) {
  return (
    <View style={[s.sec, first ? { marginTop: 0 } : null]}>
      <Mono size={11} color={C.ink} bold style={{ letterSpacing: 1.2 }}>
        {title}
      </Mono>
      {right ? <Mono size={10}>{right}</Mono> : null}
    </View>
  )
}

export function Stamp({ text, color = C.red, rotate = -5 }: { text: string; color?: string; rotate?: number }) {
  return (
    <View style={{ transform: [{ rotate: `${rotate}deg` }], borderWidth: 2, borderColor: color, borderRadius: 4, paddingHorizontal: 7, paddingVertical: 1, alignSelf: 'flex-start' }}>
      <Text style={{ fontFamily: F.monoBold, fontSize: 11, color, letterSpacing: 1 }}>{text}</Text>
    </View>
  )
}

export function Tag({ text, color }: { text: string; color: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: color, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 0 }}>
      <Text style={{ fontFamily: F.monoBold, fontSize: 9.5, color }}>{text}</Text>
    </View>
  )
}

export function Button({ label, onPress, dark = true, flex }: { label: string; onPress?: () => void; dark?: boolean; flex?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btn,
        dark ? { backgroundColor: C.ink } : { borderWidth: 1.5, borderColor: C.ink },
        flex && { flex: 1 },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: dark ? C.paper : C.ink }}>{label}</Text>
    </Pressable>
  )
}

/**
 * Regra do que é tocável (vale para o app todo):
 * - cartão que abre algo: em relevo (borda grossa embaixo e à direita) e afunda ao tocar;
 * - linha de lista: termina em ›;
 * - link: vermelho, sublinhado, termina em ›;
 * - tudo responde ao toque (ondulação do Android e leve escurecida).
 * O que não tem nenhum desses sinais é só informação.
 */
export function Tap({ style, children, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable android_ripple={{ color: 'rgba(27,26,22,0.10)', foreground: true }} {...rest} style={({ pressed }) => [style, pressed && { opacity: 0.6 }]}>
      {children}
    </Pressable>
  )
}

export function TapCard({ onPress, style, children, label }: { onPress: () => void; style?: StyleProp<ViewStyle>; children: React.ReactNode; label?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.card, s.raised, style, pressed && s.sunk]}>
      {children}
    </Pressable>
  )
}

export function Link({ label, onPress, color = C.ink, style }: { label: string; onPress: () => void; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Tap onPress={onPress} accessibilityRole="link" hitSlop={8} style={[{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }, style]}>
      <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color, textDecorationLine: 'underline', textDecorationColor: color }}>{label} ›</Text>
    </Tap>
  )
}

export function Chevron() {
  return <Text style={{ fontSize: 20, color: C.ink, marginLeft: 2 }} accessibilityElementsHidden>›</Text>
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>
}

/** Caixa branca para blocos de leitura: separa o texto do fundo de papel. */
export function Sheet({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, { padding: 14, marginTop: 4 }, style]}>{children}</View>
}

export function Note({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: C.note, borderWidth: 1, borderColor: '#E5D38A', borderRadius: 8, padding: 12, transform: [{ rotate: '-0.5deg' }] }}>
      <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.ink, lineHeight: 19 }}>{children}</Text>
    </View>
  )
}

/** Origem de cada número: ✓ veio pronto da CoinGecko; ≈ o Paper Trail calculou a partir dela. */
export const FATO = '✓'
export const CALC = '≈'
export function Legend({ style }: { style?: ViewStyle }) {
  return (
    <View style={[{ flexDirection: 'row', gap: 14, marginTop: 6 }, style]}>
      <Mono size={9.5}><Text style={{ color: C.green }}>✓</Text> {t("DADO DA COINGECKO")}</Mono>
      <Mono size={9.5}><Text style={{ color: C.ink }}>≈</Text> {t("CALCULADO PELO PAPER TRAIL")}</Mono>
    </View>
  )
}

/** Rodapé da tela. Onde há dado da CoinGecko, leva o crédito com link (guia de atribuição da CoinGecko). */
export function Foot({ children, coingecko = true }: { children: string; coingecko?: boolean }) {
  return (
    <View style={{ alignItems: 'center', marginTop: 18, marginBottom: 8 }}>
      <Fine center>{children}</Fine>
      {coingecko ? <CoinGeckoCredit /> : null}
    </View>
  )
}

/** Nota de método (de onde vem o dado, como foi calculado): recolhida num "ⓘ" para não poluir a tela. */
export function Fine({ children, center, label }: { children: React.ReactNode; center?: boolean; label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <View style={{ marginTop: 6, alignItems: center ? 'center' : 'flex-start' }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8}>
        <Text style={{ fontFamily: F.sans, fontSize: 11.5, color: C.mute }}>ⓘ {label ?? t('Como lemos isso')} {open ? '▴' : '▾'}</Text>
      </Pressable>
      {open ? <Mono size={9.5} style={{ marginTop: 3, textAlign: center ? 'center' : 'left' }}>{children}</Mono> : null}
    </View>
  )
}

/** "Data provided by CoinGecko", tocável, abre coingecko.com. */
export function CoinGeckoCredit() {
  return (
    <Pressable onPress={() => safeOpen('https://www.coingecko.com/?utm_source=paper-trail&utm_medium=referral')} accessibilityRole="link" hitSlop={8} style={{ marginTop: 6 }}>
      <Text style={{ fontFamily: F.sansSemi, fontSize: 11.5, color: C.ink, textDecorationLine: 'underline' }}>{t('Dados fornecidos pela CoinGecko')} ›</Text>
    </Pressable>
  )
}

const s = StyleSheet.create({
  sec: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 26, marginBottom: 10, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: C.ink },
  btn: { height: 48, borderRadius: 999, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  // Cartão com jeito de desenho: contorno de tinta e uma "sombra chapada" (borda mais grossa embaixo e à direita).
  card: { backgroundColor: C.card, borderWidth: 1.5, borderColor: C.ink, borderRightWidth: 3.5, borderBottomWidth: 3.5, borderRadius: 20, padding: 14 },
  raised: { borderColor: C.ink, borderWidth: 1.5, borderRightWidth: 4, borderBottomWidth: 4 },
  sunk: { borderRightWidth: 1.5, borderBottomWidth: 1.5, transform: [{ translateX: 2.5 }, { translateY: 2.5 }] },
})
