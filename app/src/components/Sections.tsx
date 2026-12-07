/**
 * Submenu de uma aba: a barra fixa no topo lista as seções da tela, na ordem em que aparecem.
 * Toque leva direto à seção; ao rolar, a seção em que você está fica marcada.
 * Uso: troque o ScrollView da aba por <SectionScroll> e marque cada seção com <Anchor id label>.
 * As âncoras podem estar em qualquer profundidade: a posição é medida em relação ao conteúdo.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ScrollView, Text, View, type ScrollViewInstance, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { C, F, S } from '../theme'
import { Tap } from './ui'

type Entry = { id: string; label: string; y: number; node: any; onJump?: () => void }
type Api = { set: (e: Entry) => void; drop: (id: string) => void; content: React.RefObject<any>; tick: number; jump: (id: string) => void }
const Ctx = createContext<Api | null>(null)

export function SectionScroll({ children, contentContainerStyle, keyboardShouldPersistTaps }: { children: ReactNode; contentContainerStyle?: StyleProp<ViewStyle>; keyboardShouldPersistTaps?: 'always' | 'never' | 'handled' }) {
  const insets = useSafeAreaInsets()
  const scroll = useRef<ScrollViewInstance>(null)
  const content = useRef<any>(null)
  const bar = useRef<ScrollViewInstance>(null)
  const [list, setList] = useState<Entry[]>([])
  const [active, setActive] = useState<string | null>(null)
  const lock = useRef(0)
  const [tick, setTick] = useState(0)

  const set = useCallback((e: Entry) => {
    setList((l) => {
      const old = l.find((x) => x.id === e.id)
      if (old && old.y === e.y && old.label === e.label) return l
      return [...l.filter((x) => x.id !== e.id), e].sort((a, b) => a.y - b.y)
    })
  }, [])
  const drop = useCallback((id: string) => setList((l) => l.filter((x) => x.id !== id)), [])

  const go = (e: Entry) => {
    setActive(e.id)
    e.onJump?.()
    lock.current = Date.now() + 700
    const to = (y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - S.s), animated: true })
    if (e.node && content.current) (e.node as any).measureLayout(content.current, (_x: number, y: number) => to(y), () => to(e.y))
    else to(e.y)
  }
  const listRef = useRef(list)
  const jump = useCallback((id: string) => {
    // Espera o conteúdo novo aparecer antes de rolar.
    setTimeout(() => {
      const e = listRef.current.find((x) => x.id === id)
      if (e) goRef.current(e)
    }, 250)
  }, [])
  const goRef = useRef(go)
  useEffect(() => {
    listRef.current = list
    goRef.current = go
  })
  const api = useMemo(() => ({ set, drop, content, tick, jump }), [set, drop, tick, jump])
  const onScroll = (ev: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (Date.now() < lock.current) return
    const y = ev.nativeEvent.contentOffset.y + 80
    let cur: string | null = null
    for (const e of list) if (e.y <= y) cur = e.id
    if (cur !== active) setActive(cur)
  }
  useEffect(() => {
    const i = list.findIndex((e) => e.id === active)
    if (i > 0) bar.current?.scrollTo({ x: Math.max(0, i * 90 - 60), animated: true })
  }, [active, list])

  const show = list.length >= 2
  return (
    <Ctx.Provider value={api}>
      <View style={{ paddingTop: insets.top, backgroundColor: C.paper, borderBottomWidth: show ? 1 : 0, borderBottomColor: C.line }}>
        {show ? (
          <ScrollView ref={bar} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: S.xl - 4, paddingVertical: 8 }}>
            {list.map((e) => {
              const on = e.id === active
              return (
                <Tap key={e.id} onPress={() => go(e)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                  style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: on ? C.ink : C.line, backgroundColor: on ? C.ink : C.card }}>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: on ? C.paper : C.ink }}>{e.label}</Text>
                </Tap>
              )
            })}
          </ScrollView>
        ) : null}
      </View>
      <ScrollView ref={scroll} onScroll={onScroll} onContentSizeChange={() => setTick((n) => n + 1)} scrollEventThrottle={64} keyboardShouldPersistTaps={keyboardShouldPersistTaps} contentContainerStyle={contentContainerStyle}>
        <View ref={content} collapsable={false}>
          {children}
        </View>
      </ScrollView>
    </Ctx.Provider>
  )
}

/** Marca o começo de uma seção do submenu. */
export function Anchor({ id, label, onJump }: { id: string; label: string; onJump?: () => void }) {
  const api = useContext(Ctx)
  const ref = useRef<any>(null)
  const drop = api?.drop
  useEffect(() => () => drop?.(id), [drop, id])
  const measure = () => {
    if (!api) return
    const n = ref.current
    if (!n || !api.content.current) return
    ;(n as any).measureLayout(api.content.current, (_x: number, y: number) => api.set({ id, label, y, node: n, onJump }), () => {})
  }
  // O conteúdo acima mudou de tamanho (algo carregou): mede de novo.
  useEffect(() => {
    measure()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api?.tick, label])
  if (!api) return null
  return <View ref={ref} collapsable={false} onLayout={measure} style={{ height: 0 }} />
}

/** Leva a tela até uma seção do submenu (por exemplo, depois de abrir uma lista). */
export function useJump() {
  return useContext(Ctx)?.jump ?? (() => {})
}
