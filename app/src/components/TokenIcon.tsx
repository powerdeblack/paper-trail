/** Ícone do token (da CoinGecko). Sem ícone ou com erro, um círculo com a inicial. */
import { useState } from 'react'
import { Image, Text, View } from 'react-native'
import { C, F } from '../theme'

export function TokenIcon({ uri, label, size = 24 }: { uri?: string | null; label?: string | null; size?: number }) {
  const [bad, setBad] = useState(false)
  const ok = !!uri && uri.startsWith('https://') && !/missing/i.test(uri) && !bad
  if (ok) return <Image source={{ uri: uri! }} onError={() => setBad(true)} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.line }} accessibilityIgnoresInvertColors />
  const ch = (label ?? '').replace(/^\$/, '').trim().charAt(0).toUpperCase() || '?'
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.sansSemi, fontSize: size * 0.45, color: C.body }}>{ch}</Text>
    </View>
  )
}
