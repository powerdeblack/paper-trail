/** Marca do Paper Trail (referência Bauhaus): P em traço grosso, alfinete vermelho no miolo, triângulo amarelo e quadrado azul. */
import Svg, { Circle, Path, Rect } from 'react-native-svg'

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" accessibilityLabel="Paper Trail">
      <Rect width={1024} height={1024} rx={220} fill="#1B1A16" />
      <Path d="M330,860 V200 H560 A170,170 0 0 1 560,540 H330" fill="none" stroke="#EFE8D8" strokeWidth={110} strokeLinejoin="miter" />
      <Circle cx={560} cy={370} r={60} fill="#D62828" />
      <Path d="M640,700 L880,780 L700,900 Z" fill="#F2C12E" />
      <Rect x={140} y={140} width={80} height={80} fill="#1D4E89" />
    </Svg>
  )
}
