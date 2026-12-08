/**
 * Capa ilustrada de cada aba: uma cena do escritório do investigador (quadro de pistas, mesa, mercado, perfil).
 * Banner largo com contorno de tinta e a sombra chapada do resto do app. Puramente decorativa.
 */
import { Image, View } from 'react-native'
import { C } from '../theme'

const SRC = {
  carteira: require('../../assets/covers/carteira.jpg'),
  mercado: require('../../assets/covers/mercado.jpg'),
  investigar: require('../../assets/covers/investigar.jpg'),
  perfil: require('../../assets/covers/perfil.jpg'),
  stable: require('../../assets/covers/stable.jpg'),
  radar: require('../../assets/covers/radar.jpg'),
  historia: require('../../assets/covers/historia.jpg'),
}

export function Cover({ name, top = 0 }: { name: keyof typeof SRC; top?: number }) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants"
      style={{ marginTop: top, marginBottom: 12, borderRadius: 20, borderWidth: 1.5, borderColor: C.ink, borderRightWidth: 3.5, borderBottomWidth: 3.5, overflow: 'hidden', backgroundColor: C.ink, aspectRatio: 3.2 }}>
      <Image source={SRC[name]} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
    </View>
  )
}
