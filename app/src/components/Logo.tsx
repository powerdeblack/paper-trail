import { View } from 'react-native'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'
/**
 * Marca do Paper Trail: um P em traço redondo, preso por um alfinete vermelho, com o fio vermelho saindo do alfinete
 * até a foto de uma pista (o quadro de investigação). Mesmo desenho do ícone do app.
 */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" accessibilityLabel="Paper Trail">
      <Rect width={1024} height={1024} rx={240} fill="#1B1A16" />
      <Mark />
    </Svg>
  )
}

/** O desenho da marca sem o fundo (para animar ou compor). */
export function Mark({ thread = true }: { thread?: boolean }) {
  return (
    <>
      <Path d="M330,250 V770" stroke="#EFE8D8" strokeWidth={128} strokeLinecap="round" fill="none" />
      <Path d="M330,250 H520 A165,165 0 0 1 520,580 H330" stroke="#EFE8D8" strokeWidth={128} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <G transform="rotate(9 790 760)">
        <Rect x={690} y={655} width={200} height={220} rx={14} fill="#EFE8D8" />
        <Rect x={716} y={681} width={148} height={132} rx={6} fill="#C9A77C" />
        <Circle cx={790} cy={735} r={30} fill="#8C6A45" />
        <Path d="M740,813 Q790,760 840,813 Z" fill="#8C6A45" />
      </G>
      {thread ? <Path d={THREAD} stroke="#D62828" strokeWidth={20} strokeLinecap="round" fill="none" /> : null}
      {thread ? <Path d={THREAD2} stroke="#D62828" strokeWidth={9} strokeLinecap="round" fill="none" opacity={0.7} /> : null}
      <Circle cx={520} cy={415} r={56} fill="#D62828" />
      <Circle cx={502} cy={397} r={15} fill="#F6C3B8" />
      <Circle cx={772} cy={690} r={26} fill="#F2C12E" />
      <Circle cx={765} cy={683} r={8} fill="#FFF3C4" />
    </>
  )
}
export const THREAD = 'M520,415 C640,470 600,640 770,690'
export const THREAD2 = 'M520,415 C650,500 640,620 775,688'

/** Nome "Paper Trail" em Helvetica (desenho do TeX Gyre Heros Bold, clone livre da Helvetica), em vetor: sai igual em qualquer aparelho. */
const WORD = 'M633 -503C633 -649 550 -729 398 -729H76V0H226V-260H413C547 -260 633 -355 633 -503ZM483 -494C483 -420 446 -385 366 -385H226V-604H366C446 -604 483 -569 483 -494ZM1181.0 0V-17C1156.0 -40 1149.0 -55 1149.0 -83V-383C1149.0 -493 1074.0 -549 928.0 -549C782.0 -549 706.0 -487 697.0 -362H832.0C839.0 -418 862.0 -436 931.0 -436C985.0 -436 1012.0 -418 1012.0 -382C1012.0 -325 970.0 -331 900.0 -319L844.0 -309C737.0 -290 685.0 -244 685.0 -146C685.0 -41 759.0 9 849.0 9C909.0 9 964.0 -17 1013.0 -68C1013.0 -40 1016.0 -16 1029.0 0ZM1012.0 -231C1012.0 -150 972.0 -104 901.0 -104C854.0 -104 825.0 -122 825.0 -162C825.0 -203 847.0 -218 905.0 -229L953.0 -238C990.0 -245 996.0 -247 1012.0 -255ZM1777.0 -270C1777.0 -430 1692.0 -549 1551.0 -549C1483.0 -549 1435.0 -520 1401.0 -460V-540H1261.0V218H1401.0V-72C1435.0 -12 1483.0 9 1551.0 9C1681.0 9 1777.0 -106 1777.0 -270ZM1637.0 -268C1637.0 -170 1588.0 -108 1519.0 -108C1449.0 -108 1401.0 -169 1401.0 -270C1401.0 -371 1449.0 -432 1519.0 -432C1590.0 -432 1637.0 -371 1637.0 -268ZM2329.0 -250C2329.0 -436 2235.0 -549 2076.0 -549C1921.0 -549 1826.0 -444 1826.0 -263C1826.0 -90 1920.0 9 2073.0 9C2194.0 9 2292.0 -46 2323.0 -152H2185.0C2173.0 -113 2129.0 -98 2078.0 -98C2012.0 -98 1970.0 -128 1966.0 -233H2328.0ZM2183.0 -326H1968.0C1977.0 -401 2012.0 -442 2074.0 -442C2134.0 -442 2176.0 -403 2183.0 -326ZM2720.0 -406V-548C2712.0 -549 2707.0 -549 2703.0 -549C2639.0 -549 2583.0 -507 2553.0 -434V-540H2413.0V0H2553.0V-287C2553.0 -369 2594.0 -410 2676.0 -410C2691.0 -410 2701.0 -409 2720.0 -406ZM3595.0 -604V-729H3011.0V-604H3232.0V0H3382.0V-604ZM3968.0 -406V-548C3960.0 -549 3955.0 -549 3951.0 -549C3887.0 -549 3831.0 -507 3801.0 -434V-540H3661.0V0H3801.0V-287C3801.0 -369 3842.0 -410 3924.0 -410C3939.0 -410 3949.0 -409 3968.0 -406ZM4501.0 0V-17C4476.0 -40 4469.0 -55 4469.0 -83V-383C4469.0 -493 4394.0 -549 4248.0 -549C4102.0 -549 4026.0 -487 4017.0 -362H4152.0C4159.0 -418 4182.0 -436 4251.0 -436C4305.0 -436 4332.0 -418 4332.0 -382C4332.0 -325 4290.0 -331 4220.0 -319L4164.0 -309C4057.0 -290 4005.0 -244 4005.0 -146C4005.0 -41 4079.0 9 4169.0 9C4229.0 9 4284.0 -17 4333.0 -68C4333.0 -40 4336.0 -16 4349.0 0ZM4332.0 -231C4332.0 -150 4292.0 -104 4221.0 -104C4174.0 -104 4145.0 -122 4145.0 -162C4145.0 -203 4167.0 -218 4225.0 -229L4273.0 -238C4310.0 -245 4316.0 -247 4332.0 -255ZM4730.0 0V-540H4590.0V0ZM4732.0 -605V-745H4592.0V-605ZM4998.0 0V-729H4858.0V0Z'
const WORD_W = 5059

export function Wordmark({ height = 20, color = '#1B1A16' }: { height?: number; color?: string }) {
  // Altura = maiúsculas + descendente do "p" (−740 a +220 em unidades da fonte).
  const vbH = 960
  return (
    <Svg width={(height * WORD_W) / vbH} height={height} viewBox={`0 -740 ${WORD_W} ${vbH}`} accessibilityLabel="Paper Trail">
      <Path d={WORD} fill={color} />
    </Svg>
  )
}

/** Símbolo + nome lado a lado. */
export function Lockup({ size = 30, color = '#1B1A16' }: { size?: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.3 }} accessibilityRole="header" accessibilityLabel="Paper Trail">
      <Logo size={size} />
      <Wordmark height={size * 0.72} color={color} />
    </View>
  )
}
