/**
 * Contadores do que a pessoa fez no app, só no aparelho: tokens investigados e trilhas compartilhadas.
 * Alimentam as insígnias. Nada disso sai do celular.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'

const KEY = 'papertrail.stats.v1'
export type Stats = { opened: string[]; shares: number }
let cur: Stats | null = null
const subs = new Set<(s: Stats) => void>()

async function load(): Promise<Stats> {
  if (cur) return cur
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}')
    cur = { opened: Array.isArray(raw.opened) ? raw.opened.filter((x: unknown) => typeof x === 'string').slice(-300) : [], shares: Number(raw.shares) || 0 }
  } catch {
    cur = { opened: [], shares: 0 }
  }
  return cur
}
async function save(s: Stats) {
  cur = s
  subs.forEach((f) => f(s))
  await AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {})
}
export async function noteOpened(token: string) {
  const s = await load()
  if (!s.opened.includes(token)) await save({ ...s, opened: [...s.opened, token].slice(-300) })
}
export async function noteShare() {
  const s = await load()
  await save({ ...s, shares: s.shares + 1 })
}
export function useStats() {
  const [s, set] = useState<Stats>(cur ?? { opened: [], shares: 0 })
  useEffect(() => {
    load().then(set)
    subs.add(set)
    return () => void subs.delete(set)
  }, [])
  return s
}
