/** Seção recolhida: título e uma linha do que tem dentro; toque para abrir. Mantém a página curta e o essencial em cima. */
import { useState, type ReactNode } from 'react'
import { Text, View } from 'react-native'
import { C, F, S } from '../theme'
import { Anchor } from './Sections'
import { Mono, Tap } from './ui'

export function Fold({ title, hint, children, open: start = false, anchor }: { title: string; hint?: string; children: ReactNode; open?: boolean; anchor?: string }) {
  const [open, setOpen] = useState(start)
  return (
    <View style={{ marginTop: S.m }}>
      {anchor ? <Anchor id={anchor} label={anchor} sub={hint} onJump={() => setOpen(true)} /> : null}
      <Tap onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title}
        style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: 12, paddingHorizontal: S.m, borderWidth: 1.5, borderColor: C.ink, borderRightWidth: 3.5, borderBottomWidth: 3.5, borderRadius: 20, backgroundColor: open ? C.ink : C.card }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: open ? C.paper : C.ink }}>{title}</Text>
          {hint ? <Mono size={10} color={open ? C.paper : C.mute}>{hint}</Mono> : null}
        </View>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 18, color: open ? C.paper : C.ink }}>{open ? '−' : '+'}</Text>
      </Tap>
      {open ? <View style={{ marginTop: S.s }}>{children}</View> : null}
    </View>
  )
}
