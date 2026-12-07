import '../global.css'

import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces'
import { IBMPlexMono_400Regular, IBMPlexMono_500Medium, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono'
import { IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold, IBMPlexSans_700Bold } from '@expo-google-fonts/ibm-plex-sans'
import { View } from 'react-native'
import { WalletAddressProvider } from '../lib/data'
import { ProfileProvider } from '../lib/profile'
import { WalletProvider } from '../lib/wallet'
import { C } from '../theme'


export default function Layout() {
  const [ok] = useFonts({
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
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
