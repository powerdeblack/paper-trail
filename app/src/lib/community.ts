/**
 * Comunidade: etiquetas fixas que os investigadores põem em tokens e carteiras, e quantos estão de olho num token.
 * Só quem entrou assinando com a carteira marca (uma carteira, uma etiqueta por alvo). Só as contagens são públicas.
 */
import { useEffect, useState } from 'react'
import * as cloud from './cloud'

type Count = cloud.CommunityCount
const counts = new Map<string, { at: number; c: Count }>()
let mine: Record<string, string> = {}
let member: number | null = null
let signed: boolean | null = null
let loadingMe: Promise<void> | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

function loadMe() {
  if (signed !== null || loadingMe) return
  loadingMe = cloud
    .me()
    .then((r) => {
      signed = !!r
      mine = r?.votes ?? {}
      member = r?.member ?? null
    })
    .catch(() => {
      signed = false
    })
    .finally(() => {
      loadingMe = null
      emit()
    })
}

/** Depois de entrar ou sair: esquece o que sabia e lê de novo quando precisar. */
export function resetMe() {
  signed = null
  mine = {}
  member = null
  emit()
}

function useTick() {
  const [, set] = useState(0)
  useEffect(() => {
    const f = () => set((x) => x + 1)
    subs.add(f)
    return () => void subs.delete(f)
  }, [])
}

export function useCommunity(targets: string[]) {
  useTick()
  const key = targets.join(',')
  useEffect(() => {
    if (!cloud.cloudOn) return
    loadMe()
    const need = targets.filter((x) => !counts.has(x) || Date.now() - counts.get(x)!.at > 60_000)
    if (!need.length) return
    cloud
      .communityCounts(need)
      .then((r) => {
        for (const x of need) counts.set(x, { at: Date.now(), c: r[x] ?? { tags: {}, watch: 0 } })
        emit()
      })
      .catch(() => {})
  }, [key])
  return {
    on: cloud.cloudOn,
    signed,
    count: (x: string) => counts.get(x)?.c ?? null,
    mine: (x: string) => mine[x] ?? null,
    /** Marca a etiqueta (ou desmarca, se já era a minha). 'signin' quando precisa entrar. */
    vote: async (x: string, tag: string): Promise<'ok' | 'signin' | 'error'> => {
      if (!signed) return 'signin'
      const prev = mine[x] ?? null
      const next = prev === tag ? null : tag
      const old = counts.get(x)?.c ?? { tags: {}, watch: 0 }
      const c: Count = { watch: old.watch, tags: { ...old.tags }, ...(old.seeker ? { seeker: { ...old.seeker } } : {}) }
      if (prev) c.tags[prev] = Math.max(0, (c.tags[prev] ?? 0) - 1)
      if (next) c.tags[next] = (c.tags[next] ?? 0) + 1
      counts.set(x, { at: Date.now(), c })
      if (next) mine[x] = next
      else delete mine[x]
      emit()
      try {
        const r = await cloud.voteOn(x, next)
        counts.set(x, { at: Date.now(), c: r.counts })
        emit()
        return 'ok'
      } catch (e) {
        counts.set(x, { at: Date.now(), c: old })
        if (prev) mine[x] = prev
        else delete mine[x]
        if ((e as Error).message === '401' || (e as Error).message === 'signin') signed = false
        emit()
        return (e as Error).message === '401' ? 'signin' : 'error'
      }
    },
  }
}

export function useMember() {
  useTick()
  useEffect(() => {
    if (cloud.cloudOn) loadMe()
  }, [])
  return member
}

/**
 * As marcações desta carteira na comunidade e quantas viraram a opinião da maioria
 * (a etiqueta dela é a mais votada no alvo, com pelo menos 3 votos). Alimenta a EXP.
 */
export function useMyVotes() {
  useTick()
  const keys = Object.keys(mine)
  const key = keys.slice(0, 30).join(',')
  useEffect(() => {
    if (!cloud.cloudOn) return
    loadMe()
    const need = keys.slice(0, 30).filter((x) => !counts.has(x))
    if (need.length)
      cloud
        .communityCounts(need)
        .then((r) => {
          for (const x of need) counts.set(x, { at: Date.now(), c: r[x] ?? { tags: {}, watch: 0 } })
          emit()
        })
        .catch(() => {})
  }, [key])
  const agreed = keys.filter((x) => {
    const c = counts.get(x)?.c
    if (!c) return false
    const total = Object.values(c.tags).reduce((a, b) => a + b, 0)
    const top = Object.entries(c.tags).sort((a, b) => b[1] - a[1])[0]
    return total >= 3 && top?.[0] === mine[x]
  }).length
  return { n: keys.length, agreed }
}
