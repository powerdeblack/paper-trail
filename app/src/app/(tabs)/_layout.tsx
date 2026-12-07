import { Tabs } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { Text, View } from 'react-native'
import { Tap as Pressable } from '../../components/ui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { t } from '../../lib/i18n'
import { C, F } from '../../theme'

// Quatro portas: o que é meu, o que o mercado faz, um token investigado a fundo, e eu.
const LABELS: Record<string, string> = { index: 'Carteira', raiox: 'Mercado', pistas: 'Investigar', perfil: 'Perfil' }
/** Formas da Bauhaus: círculo, triângulo, quadrado, losango. */
function Glyph({ name, color }: { name: string; color: string }) {
  const sz = 12
  if (name === 'index') return <View style={{ width: sz, height: sz, borderRadius: sz / 2, backgroundColor: color }} />
  if (name === 'raiox') return <View style={{ width: 0, height: 0, borderLeftWidth: sz / 2 + 1, borderRightWidth: sz / 2 + 1, borderBottomWidth: sz, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: color }} />
  if (name === 'pistas') return <View style={{ width: sz - 1, height: sz - 1, backgroundColor: color }} />
  return <View style={{ width: sz - 3, height: sz - 3, marginVertical: 2, transform: [{ rotate: '45deg' }], backgroundColor: color }} />
}

function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.paper, borderTopWidth: 3, borderTopColor: C.ink, paddingBottom: insets.bottom, height: 62 + insets.bottom }}>
      {state.routes.map((r, i) => {
        const on = state.index === i
        return (
          <Pressable
            key={r.key}
            accessibilityRole="tab"
            accessibilityLabel={t(LABELS[r.name])}
            accessibilityState={{ selected: on }}
            onPress={() => navigateToTab(r.key)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}
          >
            <Glyph name={r.name} color={on ? C.red : C.mute} />
            <Text style={{ fontFamily: on ? F.sansBold : F.sansMed, fontSize: 12, color: on ? C.ink : C.mute }}>{t(LABELS[r.name])}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <Bar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="raiox" />
      <Tabs.Screen name="pistas" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  )
}
