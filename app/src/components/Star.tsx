/** Estrela de um token: guarda em Mercado › seus tokens salvos (e na nuvem, com o perfil). */
import { Text } from 'react-native'
import { t } from '../lib/i18n'
import { useProfile } from '../lib/profile'
import { C, F } from '../theme'
import { Tap } from './ui'

export function Star({ address, symbol, name, size = 26 }: { address: string; symbol: string; name: string; size?: number }) {
  const { profile, toggleStar } = useProfile()
  const on = (profile.stars ?? []).some((x) => x.address === address)
  return (
    <Tap onPress={() => toggleStar({ address, symbol, name })} hitSlop={10} accessibilityRole="button" accessibilityState={{ selected: on }}
      accessibilityLabel={on ? t('Tirar dos salvos') : t('Salvar nos meus tokens')} style={{ paddingHorizontal: 4 }}>
      <Text style={{ fontFamily: F.sans, fontSize: size, lineHeight: size + 4, color: on ? C.gold : C.mute }}>{on ? '★' : '☆'}</Text>
    </Tap>
  )
}
