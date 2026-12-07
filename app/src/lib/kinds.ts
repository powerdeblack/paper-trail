/**
 * Que tipo de conta é cada endereço: carteira comum, pool de liquidez, curva da pump.fun, staking,
 * cofre de bloqueio, multisig, programa ou conta de outro programa. Vem do dono da conta na rede
 * Solana (dado público). O celular pergunta direto a um nó público; se falhar, pergunta ao servidor.
 */
import { useEffect, useState } from 'react'

const PROXY = process.env.EXPO_PUBLIC_PROXY_URL
// Nós públicos tentados em ordem pelo celular.
const RPCS = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com']
const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export type Kind = 'wallet' | 'pool' | 'curve' | 'stake' | 'lock' | 'multisig' | 'program' | 'vault' | 'exchange' | 'empty'
export type KindRow = { kind: Kind; via: string }

// Programa dono da conta → tipo e o nome que aparece.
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
// Endereços conhecidos sem conta própria (autoridades de pool) e carteiras públicas de corretoras.
const KNOWN: Record<string, KindRow> = {
  '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1': { kind: 'pool', via: 'Raydium' },
  GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL: { kind: 'pool', via: 'Raydium CPMM' },
  '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM': { kind: 'exchange', via: 'Binance' },
  '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9': { kind: 'exchange', via: 'Binance' },
}

const cache = new Map<string, KindRow>()

export function classify(v: { owner: string; executable: boolean } | null): KindRow {
  if (!v) return { kind: 'empty', via: '' }
  if (v.executable) return { kind: 'program', via: '' }
  const o = OWNERS[v.owner]
  return o ? { kind: o[0], via: o[1] } : { kind: 'vault', via: '' }
}

async function direct(list: string[]): Promise<Record<string, KindRow>> {
  let last: unknown
  for (const url of RPCS) {
    try {
      return await ask(url, list)
    } catch (e) {
      last = e
    }
  }
  throw last
}

async function ask(RPC: string, list: string[]): Promise<Record<string, KindRow>> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 8000)
  const r = await fetch(RPC, {
    method: 'POST',
    signal: ctl.signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [list, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }] }),
  }).finally(() => clearTimeout(timer))
  if (!r.ok) throw new Error(String(r.status))
  const vals = ((await r.json()) as any)?.result?.value
  if (!Array.isArray(vals) || vals.length !== list.length) throw new Error('rpc')
  const out: Record<string, KindRow> = {}
  list.forEach((a, i) => (out[a] = classify(vals[i])))
  return out
}

async function viaServer(list: string[]): Promise<Record<string, KindRow>> {
  if (!PROXY) throw new Error('no proxy')
  const r = await fetch(`${PROXY}/kinds?a=${list.join(',')}`)
  if (!r.ok) throw new Error(String(r.status))
  return (await r.json()) as Record<string, KindRow>
}

/** Tipos de vários endereços (até 50 por vez). Endereço que a rede não respondeu fica de fora. */
export async function loadKinds(addrs: string[], labels: Record<string, string | null | undefined> = {}): Promise<Record<string, KindRow>> {
  const out: Record<string, KindRow> = {}
  const todo: string[] = []
  for (const a of [...new Set(addrs)].filter((x) => SOL.test(x))) {
    const k = KNOWN[a] ?? cache.get(a)
    if (k) out[a] = k
    else todo.push(a)
  }
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50)
    const got = await direct(part).catch(() => viaServer(part)).catch(() => ({}) as Record<string, KindRow>)
    for (const [a, k] of Object.entries(got)) {
      cache.set(a, k)
      out[a] = k
    }
  }
  // A CoinGecko marca algumas contas de pool como "LP": vale como pool mesmo sem resposta da rede.
  for (const [a, l] of Object.entries(labels)) if (l === 'LP' && (!out[a] || out[a].kind === 'vault' || out[a].kind === 'empty')) out[a] = { kind: 'pool', via: out[a]?.via || 'LP' }
  return out
}

export function useKinds(addrs: string[], labels?: Record<string, string | null | undefined>) {
  const [kinds, setKinds] = useState<Record<string, KindRow>>({})
  const key = addrs.join(',')
  useEffect(() => {
    let live = true
    if (!addrs.length) return
    loadKinds(addrs, labels).then((k) => live && setKinds(k))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return kinds
}
