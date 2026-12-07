// Wallet kinds: asks a Solana RPC node who owns each address and maps the owner program to a kind
// (ordinary wallet, liquidity pool, staking, token lock, multisig, program). The answer is public
// on-chain data; it is cached in KV for a day because an account's owner rarely changes.

export interface KindsEnv {
  PROFILES: KVNamespace
  SOLANA_RPC?: string
}

export type Kind = 'wallet' | 'pool' | 'curve' | 'stake' | 'lock' | 'multisig' | 'program' | 'vault' | 'empty'

// Free public nodes, tried in order (the official one refuses requests from Cloudflare).
/** O segredo SOLANA_RPC pode ser o endereço completo ou só a chave da Helius. Devolve sempre um endereço válido (ou nada). */
export function rpcList(env: { SOLANA_RPC?: string }): string[] {
  const v = (env.SOLANA_RPC ?? '').trim().replace(/^["']|["']$/g, '')
  let mine: string | null = null
  if (/^https:\/\//.test(v)) {
    try {
      mine = new URL(v).toString()
    } catch {
      mine = null
    }
  } else if (/^[A-Za-z0-9-]{20,80}$/.test(v)) mine = `https://mainnet.helius-rpc.com/?api-key=${v}`
  return mine ? [mine, ...RPCS] : RPCS
}
const hostOf = (u: string) => {
  try {
    return new URL(u).host
  } catch {
    return '?'
  }
}

export const RPCS = [
  'https://solana-rpc.publicnode.com',
  'https://solana.api.onfinality.io/public',
  'https://endpoints.omniatech.io/v1/sol/mainnet/public',
  'https://public.rpc.solanavibestation.com',
  'https://solana.drpc.org',
  'https://api.mainnet-beta.solana.com',
]
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

// Owner program -> kind, with the name the app shows.
const OWNERS: Record<string, [Kind, string]> = {
  '11111111111111111111111111111111': ['wallet', ''],
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': ['pool', 'Raydium'],
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: ['pool', 'Raydium CPMM'],
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: ['pool', 'Raydium CLMM'],
  LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj: ['curve', 'LaunchLab'],
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: ['pool', 'Orca'],
  '9W959DqEETiGZocYWCQPaJ6sBmUzgfxXfqGeTEdp3aQP': ['pool', 'Orca'],
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: ['pool', 'Meteora DLMM'],
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: ['pool', 'Meteora'],
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: ['pool', 'Meteora DAMM'],
  dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN: ['curve', 'Meteora DBC'],
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P': ['curve', 'pump.fun'],
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: ['pool', 'PumpSwap'],
  PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY: ['pool', 'Phoenix'],
  Stake11111111111111111111111111111111111111: ['stake', 'Stake'],
  strmRqUCoQUgGUan5YhzUZa6KqdzwX5L6FpUxfmKg5m: ['lock', 'Streamflow'],
  LocpQgucEQHbqNABEYvBvwoxCPsSbG91A1QaQhQQqjn: ['lock', 'Jupiter Lock'],
  SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu: ['multisig', 'Squads'],
  SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf: ['multisig', 'Squads'],
}
// Pool authorities that have no account of their own (program-derived addresses).
const KNOWN: Record<string, [Kind, string]> = {
  '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1': ['pool', 'Raydium'],
  GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL: ['pool', 'Raydium CPMM'],
}

export type KindRow = { kind: Kind; via: string }

export async function kinds(env: KindsEnv, list: string[]): Promise<Record<string, KindRow>> {
  const addrs = [...new Set(list.filter((a) => ADDR.test(a)))].slice(0, 50)
  const out: Record<string, KindRow> = {}
  const todo: string[] = []
  await Promise.all(
    addrs.map(async (a) => {
      if (KNOWN[a]) return void (out[a] = { kind: KNOWN[a][0], via: KNOWN[a][1] })
      const hit = (await env.PROFILES.get(`k:${a}`, 'json')) as KindRow | null
      if (hit) out[a] = hit
      else todo.push(a)
    }),
  )
  if (!todo.length) return out
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [todo, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }] })
  let vals: ({ owner: string; executable: boolean } | null)[] | undefined
  let why = ''
  for (const url of rpcList(env)) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
      if (!r.ok) {
        why += `${hostOf(url)} ${r.status} ${(await r.text()).slice(0, 50)}; `
        continue
      }
      const j = (await r.json()) as { result?: { value: ({ owner: string; executable: boolean } | null)[] } }
      if (j.result?.value?.length === todo.length) {
        vals = j.result.value
        break
      }
      why += `${hostOf(url)} bad ${JSON.stringify(j).slice(0, 60)}; `
    } catch (e) {
      why += `${hostOf(url)} ${(e as Error).message}; `
    }
  }
  // Sem RPC agora: devolve o que já se sabe (lista conhecida e cache) e deixa o resto sem tipo.
  if (!vals) {
    console.log('kinds: rpc unavailable', why.slice(0, 300))
    await env.PROFILES.put('k:lastfail', why.slice(0, 600), { expirationTtl: 86400 })
    return out
  }
  await Promise.all(
    todo.map(async (a, i) => {
      const v = vals[i]
      let row: KindRow
      if (!v) row = { kind: 'empty', via: '' }
      else if (v.executable) row = { kind: 'program', via: '' }
      else if (OWNERS[v.owner]) row = { kind: OWNERS[v.owner][0], via: OWNERS[v.owner][1] }
      else row = { kind: 'vault', via: '' } // owned by some other program: a vault, escrow or protocol account
      out[a] = row
      await env.PROFILES.put(`k:${a}`, JSON.stringify(row), { expirationTtl: 86400 })
    }),
  )
  return out
}
