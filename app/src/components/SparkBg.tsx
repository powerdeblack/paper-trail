/**
 * Fundo de linha com o gráfico de 7 dias do token, bem clarinho. A cor segue a variação que a linha mostra (`up`);
 * sem ela, verde se subiu na semana e vermelho se caiu.
 * Fica atrás do conteúdo da linha (posição absoluta) e não recebe toques.
 */
import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'
import { C } from '../theme'

let n = 0
export function SparkBg({ data, up: upIn }: { data?: number[]; up?: boolean }) {
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [id] = useState(() => 'sg' + n++)
  if (!data || data.length < 3) return null
  const up = upIn ?? data[data.length - 1] >= data[0]
  const col = up ? C.green : C.red
  const lo = Math.min(...data), hi = Math.max(...data)
  const { w, h } = box
  const top = h * 0.12
  const y = (v: number) => (hi > lo ? top + (1 - (v - lo) / (hi - lo)) * (h - top) * 0.92 : h / 2)
  const x = (i: number) => (i / (data.length - 1)) * w
  const line = data.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  return (
    <View pointerEvents="none" onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {w > 0 ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={col} stopOpacity={0.13} />
              <Stop offset="1" stopColor={col} stopOpacity={0.02} />
            </LinearGradient>
          </Defs>
          <Path d={`${line}L${w},${h}L0,${h}Z`} fill={`url(#${id})`} />
          <Path d={line} stroke={col} strokeOpacity={0.35} strokeWidth={1.2} fill="none" />
        </Svg>
      ) : null}
    </View>
  )
}
