// Seeker Genesis Token check on the server: a vote only gets Seeker weight if the voter's wallet holds
// a token that is a member of the official SGT group (Token-2022 group-member extension), read from a
// public Solana node. Same rule as @solana-mobile/skr-genesis-token, without trusting names or metadata.
// Cached 6 h per wallet in the edge cache (no KV writes).

import { RPCS, type KindsEnv } from './kinds'

const SGT_GROUP = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te'
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

async function rpc<T>(env: KindsEnv, method: string, params: unknown[]): Promise<T | null> {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  for (const url of env.SOLANA_RPC ? [env.SOLANA_RPC, ...RPCS] : RPCS) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
      if (!r.ok) continue
      const j = (await r.json()) as { result?: T }
      if (j.result !== undefined) return j.result
    } catch {
      // next node
    }
  }
  return null
}

/** Member number of the wallet's Seeker Genesis Token, 0 if none, null if no node answered. */
export async function seekerOf(env: KindsEnv, ctx: ExecutionContext, owner: string): Promise<number | null> {
  const key = new Request(`https://cache.local/sgt1/${owner}`)
  const hit = await caches.default.match(key)
  if (hit) return Number(await hit.text())
  type Acc = { account: { data: { parsed?: { info?: { mint?: string; tokenAmount?: { amount?: string } } } } } }
  const accs = await rpc<{ value: Acc[] }>(env, 'getTokenAccountsByOwner', [owner, { programId: TOKEN_2022 }, { encoding: 'jsonParsed' }])
  if (!accs) return null
  const mints = accs.value.filter((a) => a.account.data.parsed?.info?.tokenAmount?.amount === '1').map((a) => a.account.data.parsed!.info!.mint!).filter(Boolean).slice(0, 100)
  let n = 0
  if (mints.length) {
    type Ext = { extension: string; state?: { group?: string; memberNumber?: number; metadataAddress?: string } }
    const info = await rpc<{ value: ({ owner: string; data: { parsed?: { info?: { extensions?: Ext[] } } } } | null)[] }>(env, 'getMultipleAccounts', [mints, { encoding: 'jsonParsed' }])
    if (!info) return null
    for (const v of info.value) {
      if (!v || v.owner !== TOKEN_2022) continue
      const ext = v.data.parsed?.info?.extensions ?? []
      const member = ext.find((e) => e.extension === 'tokenGroupMember')?.state
      const pointer = ext.find((e) => e.extension === 'metadataPointer')?.state
      if (member?.group === SGT_GROUP && pointer?.metadataAddress === SGT_GROUP && member.memberNumber) {
        n = member.memberNumber
        break
      }
    }
  }
  ctx.waitUntil(caches.default.put(key, new Response(String(n), { headers: { 'cache-control': 'public, max-age=21600' } })))
  return n
}
