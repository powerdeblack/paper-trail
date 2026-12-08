// Quando um token entrou na carteira pela primeira vez: lido na própria blockchain, sem depender da janela de 7 dias da
// CoinGecko. A conta de token da carteira para aquele token tem endereço fixo (a "conta associada"), que guarda o histórico
// mesmo depois de fechada. A transação mais antiga dela é a primeira entrada: dali saem a data, a quantidade e se foi
// compra (a carteira pagou SOL ou stablecoin na mesma transação) ou recebimento (airdrop, transferência).
// O valor do dia vem do fechamento diário da maior pool do token na CoinGecko. Guardado 24 h por carteira e token.

import { rpcList, type KindsEnv } from './kinds'

export interface EntryEnv extends KindsEnv {
  COINGECKO_API_KEY: string
}

export type Entry = {
  at: number
  amount: number
  kind: 'buy' | 'receive'
  /** valor da quantidade recebida pelo preço do dia (US$) */
  usd: number | null
  /** o que a carteira pagou na mesma transação, quando foi compra */
  paidSol: number | null
  paidUsd: number | null
  sig: string
  /** true se o histórico era longo demais e a data pode ser mais antiga */
  partial: boolean
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const SOL_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const STABLES = new Set(['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB'])

function b58decode(s: string): Uint8Array {
  let n = 0n
  for (const c of s) {
    const i = B58.indexOf(c)
    if (i < 0) throw new Error('bad base58')
    n = n * 58n + BigInt(i)
  }
  const out: number[] = []
  while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n }
  for (const c of s) { if (c !== '1') break; out.unshift(0) }
  return Uint8Array.from(out)
}

function b58encode(b: Uint8Array): string {
  let n = 0n
  for (const x of b) n = n * 256n + BigInt(x)
  let s = ''
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n }
  for (const x of b) { if (x !== 0) break; s = '1' + s }
  return s
}

// Curva ed25519: um endereço derivado (PDA) precisa estar FORA da curva.
const P = 2n ** 255n - 19n
const D = (-121665n * inv(121666n)) % P
const SQRT_M1 = pow(2n, (P - 1n) / 4n)
function mod(a: bigint) { const r = a % P; return r >= 0n ? r : r + P }
function pow(b: bigint, e: bigint): bigint { let r = 1n; b = mod(b); while (e > 0n) { if (e & 1n) r = (r * b) % P; b = (b * b) % P; e >>= 1n } return r }
function inv(a: bigint) { return pow(a, P - 2n) }
function onCurve(bytes: Uint8Array): boolean {
  let y = 0n
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? bytes[i] & 0x7f : bytes[i])
  if (y >= P) return false
  const y2 = mod(y * y)
  const u = mod(y2 - 1n)
  const v = mod(D * y2 + 1n)
  const v3 = mod(v * v * v)
  let x = mod(u * v3 * pow(u * v3 * v3 * v, (P - 5n) / 8n))
  const vx2 = mod(v * x * x)
  if (vx2 === u) return true
  if (vx2 === mod(-u)) { x = mod(x * SQRT_M1); return true }
  return false
}

async function pda(seeds: Uint8Array[], program: Uint8Array): Promise<string | null> {
  const tag = new TextEncoder().encode('ProgramDerivedAddress')
  for (let bump = 255; bump >= 0; bump--) {
    const parts = [...seeds, Uint8Array.of(bump), program, tag]
    const buf = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
    let o = 0
    for (const p of parts) { buf.set(p, o); o += p.length }
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf))
    if (!onCurve(h)) return b58encode(h)
  }
  return null
}

async function rpc<T>(env: KindsEnv, method: string, params: unknown[]): Promise<T | null> {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  for (const url of rpcList(env)) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
      if (!r.ok) continue
      const j = (await r.json()) as { result?: T }
      if (j.result !== undefined) return j.result
    } catch {
      // próximo nó
    }
  }
  return null
}

async function cg(env: EntryEnv, path: string): Promise<any> {
  const r = await fetch(`https://pro-api.coingecko.com/api/v3${path}`, { headers: { accept: 'application/json', 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
  return r.ok ? r.json() : null
}

/** As assinaturas mais antigas de uma conta, da primeira para a seguinte (até 6 páginas de 1000). */
async function oldest(env: KindsEnv, acct: string): Promise<{ sigs: string[]; partial: boolean } | null> {
  let before: string | undefined
  let tail: string[] = []
  for (let i = 0; i < 6; i++) {
    const page = await rpc<{ signature: string; err: unknown }[]>(env, 'getSignaturesForAddress', [acct, { limit: 1000, ...(before ? { before } : {}) }])
    if (!page || !page.length) break
    const ok = page.filter((x) => !x.err).map((x) => x.signature)
    tail = [...tail, ...ok].slice(-15)
    before = page[page.length - 1].signature
    if (page.length < 1000) return tail.length ? { sigs: tail.reverse(), partial: false } : null
  }
  return tail.length ? { sigs: tail.reverse(), partial: !!before } : null
}

/** Preço do token no dia `at` (fechamento diário da maior pool em que ele é a base). */
async function priceAt(env: EntryEnv, mint: string, at: number): Promise<number | null> {
  const pools = await cg(env, `/onchain/networks/solana/tokens/${mint}/pools?page=1&sort=h24_volume_usd_liquidity_desc`)
  const p = (pools?.data ?? []).find((x: any) => String(x.relationships?.base_token?.data?.id ?? '') === `solana_${mint}`)
  const addr = String(p?.attributes?.address ?? '')
  if (!SOL_RE.test(addr)) return null
  const o = await cg(env, `/onchain/networks/solana/pools/${addr}/ohlcv/day?aggregate=1&limit=2&before_timestamp=${at + 86400}&currency=usd`)
  const list = ((o?.data?.attributes?.ohlcv_list ?? []) as number[][]).sort((a, b) => b[0] - a[0])
  const c = list.find((x) => x[0] <= at) ?? list[list.length - 1]
  return c ? Number(c[4]) || null : null
}

export async function entryOf(env: EntryEnv, ctx: ExecutionContext, owner: string, mint: string): Promise<Entry | null> {
  if (!SOL_RE.test(owner) || !SOL_RE.test(mint)) return null
  const key = new Request(`https://cache.local/entry2/${owner}/${mint}`)
  const hit = await caches.default.match(key)
  if (hit) return (await hit.json()) as Entry | null
  let out: Entry | null = null
  try {
    const o = b58decode(owner), m = b58decode(mint), ap = b58decode(ATA_PROGRAM)
    for (const prog of [TOKEN, TOKEN_2022]) {
      const ata = await pda([o, b58decode(prog), m], ap)
      if (!ata) continue
      const first = await oldest(env, ata)
      if (!first) continue
      for (const sig of first.sigs) {
        const tx = await rpc<any>(env, 'getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }])
        if (!tx?.meta) continue
        const pre = (tx.meta.preTokenBalances ?? []) as any[]
        const post = (tx.meta.postTokenBalances ?? []) as any[]
        const bal = (list: any[], mt: string) => list.filter((b) => b.owner === owner && b.mint === mt).reduce((a, b) => a + (Number(b.uiTokenAmount?.uiAmount) || 0), 0)
        const amount = bal(post, mint) - bal(pre, mint)
        if (!(amount > 0)) continue
        // O que a carteira pagou na mesma transação: SOL que saiu (menos a taxa) ou stablecoin que saiu.
        const keys = (tx.transaction?.message?.accountKeys ?? []).map((k: any) => (typeof k === 'string' ? k : k.pubkey))
        const i = keys.indexOf(owner)
        const solOut = i >= 0 ? ((tx.meta.preBalances?.[i] ?? 0) - (tx.meta.postBalances?.[i] ?? 0) - (i === 0 ? tx.meta.fee ?? 0 : 0)) / 1e9 : 0
        let stableOut = 0
        for (const st of STABLES) stableOut += Math.max(0, bal(pre, st) - bal(post, st))
        const W = 'So11111111111111111111111111111111111111112'
        const wsol = Math.max(0, bal(pre, W) - bal(post, W))
        const paidSol = solOut + wsol > 0.003 ? solOut + wsol : null
        const paidUsd = stableOut > 0.01 ? stableOut : null
        const at = Number(tx.blockTime) || 0
        const px = STABLES.has(mint) ? 1 : at ? await priceAt(env, mint, at) : null
        out = { at, amount, kind: paidSol || paidUsd ? 'buy' : 'receive', usd: px ? px * amount : null, paidSol, paidUsd, sig, partial: first.partial }
        break
      }
      if (out) break
    }
  } catch {
    out = null
  }
  ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify(out), { headers: { 'cache-control': `public, max-age=${out ? 86400 : 1800}` } })))
  return out
}
