// Community: fixed tags on tokens and wallets, and how many people watch a token.
//
// - Only signed-in wallets vote (Sign In With Solana session): one wallet, one tag per target.
// - Tags come from a fixed list, never free text: nobody can write an accusation here.
// - Only counts are public. Who voted is kept only in the voter's own record (to change or erase the vote).
// - "Watching" = the token is starred in a signed-in profile (updated when the profile is saved).
// - Member number: the order in which a wallet first signed in.
//
// - Seeker weight: a vote from a wallet holding a Seeker Genesis Token (checked on the server) is also
//   counted in `seeker`; the app weighs those more. The voter's record marks it with a trailing '*'.
//
// KV keys: cc:{target} = {tags:{tag:n}, seeker:{tag:n}, watch:n} · cm:{voter} = {target: tag or tag*} · m:{voter} = member number · members = counter.

import type { CloudProfile, ProfileEnv } from './profile'

const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
export const TOKEN_TAGS = ['scam', 'fakevol', 'devgone', 'real', 'active'] as const
export const WALLET_TAGS = ['dumper', 'volbot', 'flipper', 'whale', 'scammer'] as const
const ALL = new Set<string>([...TOKEN_TAGS, ...WALLET_TAGS])
const MAX_VOTES = 300

type Count = { tags: Record<string, number>; seeker?: Record<string, number>; watch: number }
const empty = (): Count => ({ tags: {}, watch: 0 })

async function getCount(env: ProfileEnv, target: string): Promise<Count> {
  return ((await env.PROFILES.get(`cc:${target}`, 'json')) as Count | null) ?? empty()
}
async function putCount(env: ProfileEnv, target: string, c: Count) {
  for (const [k, v] of Object.entries(c.tags)) if (v <= 0) delete c.tags[k]
  if (c.seeker) {
    for (const [k, v] of Object.entries(c.seeker)) if (v <= 0) delete c.seeker[k]
    if (!Object.keys(c.seeker).length) delete c.seeker
  }
  c.watch = Math.max(0, c.watch)
  if (!Object.keys(c.tags).length && !c.watch) await env.PROFILES.delete(`cc:${target}`)
  else await env.PROFILES.put(`cc:${target}`, JSON.stringify(c))
}

/** Public counts for up to 30 targets. */
export async function counts(env: ProfileEnv, list: string[]) {
  const ok = [...new Set(list.filter((a) => SOL.test(a)))].slice(0, 30)
  const out: Record<string, Count> = {}
  await Promise.all(ok.map(async (a) => (out[a] = await getCount(env, a))))
  return out
}

async function rawVotes(env: ProfileEnv, voter: string): Promise<Record<string, string>> {
  return ((await env.PROFILES.get(`cm:${voter}`, 'json')) as Record<string, string> | null) ?? {}
}
/** The voter's tags (without the Seeker mark). */
export async function myVotes(env: ProfileEnv, voter: string): Promise<Record<string, string>> {
  return Object.fromEntries(Object.entries(await rawVotes(env, voter)).map(([k, v]) => [k, v.replace(/\*$/, '')]))
}
const bump = (c: Count, raw: string, d: number) => {
  const tag = raw.replace(/\*$/, '')
  c.tags[tag] = (c.tags[tag] ?? 0) + d
  if (raw.endsWith('*')) {
    c.seeker = c.seeker ?? {}
    c.seeker[tag] = (c.seeker[tag] ?? 0) + d
  }
}

/** Sets (or clears, with tag null) the voter's tag on a target. Returns the new counts. */
export async function vote(env: ProfileEnv, voter: string, target: string, tag: string | null, seeker = false) {
  if (!SOL.test(target) || target === voter) return null
  if (tag !== null && !ALL.has(tag)) return null
  const mine = await rawVotes(env, voter)
  const prev = mine[target] ?? null
  const next = tag ? tag + (seeker ? '*' : '') : null
  if (prev === next) return getCount(env, target)
  if (tag && !prev && Object.keys(mine).length >= MAX_VOTES) return null
  const c = await getCount(env, target)
  if (prev) bump(c, prev, -1)
  if (next) bump(c, next, 1)
  await putCount(env, target, c)
  if (next) mine[target] = next
  else delete mine[target]
  await env.PROFILES.put(`cm:${voter}`, JSON.stringify(mine))
  return c
}

/** Keeps "watching" counts in step with the starred tokens when a profile is saved or erased. */
export async function syncWatch(env: ProfileEnv, before: CloudProfile | null, after: CloudProfile | null) {
  const a = new Set((before?.stars ?? []).map((s) => s.address))
  const b = new Set((after?.stars ?? []).map((s) => s.address))
  const changes: [string, number][] = [...[...b].filter((x) => !a.has(x)).map((x) => [x, 1] as [string, number]), ...[...a].filter((x) => !b.has(x)).map((x) => [x, -1] as [string, number])]
  for (const [t, d] of changes.slice(0, 60)) {
    const c = await getCount(env, t)
    c.watch += d
    await putCount(env, t, c)
  }
}

/** Erases every vote of a wallet (when the user deletes their profile). */
export async function eraseVotes(env: ProfileEnv, voter: string) {
  const mine = await rawVotes(env, voter)
  for (const [target, raw] of Object.entries(mine)) {
    const c = await getCount(env, target)
    bump(c, raw, -1)
    await putCount(env, target, c)
  }
  await env.PROFILES.delete(`cm:${voter}`)
}

/** The wallet's member number, given on first sign-in. */
export async function member(env: ProfileEnv, who: string, assign: boolean): Promise<number | null> {
  const have = await env.PROFILES.get(`m:${who}`)
  if (have) return Number(have)
  if (!assign) return null
  const n = Number((await env.PROFILES.get('members')) ?? '0') + 1
  await env.PROFILES.put('members', String(n))
  await env.PROFILES.put(`m:${who}`, String(n))
  return n
}
