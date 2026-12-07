import { Tabs } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { Text, View } from 'react-native'
import { Tap as Pressable } from '../../components/ui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { t } from '../../lib/i18n'
import { C, F } from '../../theme'

const LABELS: Record<string, string> = { index: 'Carteira', raiox: 'Raio-X', pistas: 'Pistas', perfil: 'Perfil' }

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
            accessibilityState={{ selected: on }}
            onPress={() => navigateToTab(r.key)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}
          >
            <Text style={{ fontFamily: on ? F.sansBold : F.sansMed, fontSize: 12, color: on ? C.ink : C.mute }}>{t(LABELS[r.name])}</Text>
            <View style={{ width: 22, height: 3, borderRadius: 2, backgroundColor: on ? C.red : 'transparent' }} />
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
