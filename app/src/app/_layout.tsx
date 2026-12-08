import '../global.css'

import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces'
import { DMMono_500Medium } from '@expo-google-fonts/dm-mono'
import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans'
import { View } from 'react-native'
import { WalletAddressProvider } from '../lib/data'
import { ProfileProvider } from '../lib/profile'
import { WalletProvider } from '../lib/wallet'
import { C } from '../theme'


export default function Layout() {
  const [ok] = useFonts({
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    DMMono_500Medium,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  })
  if (!ok) return <View style={{ flex: 1, backgroundColor: C.paper }} />
  return (
    <WalletProvider>
      <ProfileProvider>
        <WalletAddressProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.paper } }} />
        </WalletAddressProvider>
      </ProfileProvider>
    </WalletProvider>
  )
}
