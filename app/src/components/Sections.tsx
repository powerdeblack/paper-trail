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
import { t } from '../lib/i18n'

/** "QUEM PODE CRIAR · OFERTA" → "Quem pode criar · oferta": a descrição em caixa baixa, com a primeira letra maiúscula. */
const sentence = (s: string) => (s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLocaleLowerCase() : s)

type Entry = { id: string; label: string; sub?: string; y: number; node: any; onJump?: () => void }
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
  const [menu, setMenu] = useState(false)
  const [barH, setBarH] = useState(0)

  const set = useCallback((e: Entry) => {
    setList((l) => {
      const old = l.find((x) => x.id === e.id)
      if (old && old.y === e.y && old.label === e.label && old.sub === e.sub) return l
      return [...l.filter((x) => x.id !== e.id), e].sort((a, b) => a.y - b.y)
    })
  }, [])
  const drop = useCallback((id: string) => setList((l) => l.filter((x) => x.id !== id)), [])

  const go = (e: Entry) => {
    setMenu(false)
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
      <View style={{ flex: 1 }}>
      <View onLayout={(e) => setBarH(e.nativeEvent.layout.height)} style={{ paddingTop: insets.top, backgroundColor: C.paper, borderBottomWidth: show ? 1 : 0, borderBottomColor: C.line }}>
        {show ? (
          <ScrollView ref={bar} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: S.xl - 4, paddingVertical: 8 }}>
            <Tap onPress={() => setMenu(!menu)} accessibilityRole="button" accessibilityLabel={t('Todas as seções')} accessibilityState={{ expanded: menu }}
              style={{ width: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: C.ink, backgroundColor: menu ? C.ink : C.card }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: menu ? C.paper : C.ink }}>{menu ? '✕' : '☰'}</Text>
            </Tap>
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
      {show && menu ? (
        <View style={{ position: 'absolute', top: barH, left: 0, right: 0, bottom: 0, zIndex: 20, elevation: 20 }}>
          <Tap onPress={() => setMenu(false)} accessibilityLabel={t('Fechar')} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(27,26,22,0.35)' }} />
          <ScrollView style={{ maxHeight: '85%', backgroundColor: C.card, borderBottomLeftRadius: 14, borderBottomRightRadius: 14 }} contentContainerStyle={{ paddingHorizontal: S.xl, paddingBottom: S.m }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingTop: S.m, paddingBottom: 4 }}>
              <Text style={{ fontFamily: F.monoBold, fontSize: 10.5, letterSpacing: 1.6, color: C.mute }}>{t('SEÇÕES')}</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
            </View>
            {list.map((e) => {
              const on = e.id === active
              return (
                <Tap key={e.id} onPress={() => go(e)} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line }}>
                  <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: on ? C.ink : 'transparent' }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.sansSemi, fontSize: 16, color: C.ink }}>{e.label}</Text>
                    {e.sub ? <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.mute, marginTop: 2 }} numberOfLines={2}>{sentence(e.sub)}</Text> : null}
                  </View>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: 16, color: C.mute }}>›</Text>
                </Tap>
              )
            })}
          </ScrollView>
        </View>
      ) : null}
      <ScrollView ref={scroll} onScroll={onScroll} onContentSizeChange={() => setTick((n) => n + 1)} scrollEventThrottle={64} keyboardShouldPersistTaps={keyboardShouldPersistTaps} contentContainerStyle={contentContainerStyle}>
        <View ref={content} collapsable={false}>
          {children}
        </View>
      </ScrollView>
      </View>
    </Ctx.Provider>
  )
}

/** Marca o começo de uma seção do submenu. */
export function Anchor({ id, label, sub, onJump }: { id: string; label: string; sub?: string; onJump?: () => void }) {
  const api = useContext(Ctx)
  const ref = useRef<any>(null)
  const drop = api?.drop
  useEffect(() => () => drop?.(id), [drop, id])
  const measure = () => {
    if (!api) return
    const n = ref.current
    if (!n || !api.content.current) return
    ;(n as any).measureLayout(api.content.current, (_x: number, y: number) => api.set({ id, label, sub, y, node: n, onJump }), () => {})
  }
  // O conteúdo acima mudou de tamanho (algo carregou): mede de novo.
  useEffect(() => {
    measure()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api?.tick, label, sub])
  if (!api) return null
  return <View ref={ref} collapsable={false} onLayout={measure} style={{ height: 0 }} />
}

/** Leva a tela até uma seção do submenu (por exemplo, depois de abrir uma lista). */
export function useJump() {
  return useContext(Ctx)?.jump ?? (() => {})
}
