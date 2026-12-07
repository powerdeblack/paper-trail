// O livro da carteira: o histórico dela lido pela API de transações traduzidas da Helius (a mesma chave do SOLANA_RPC).
// Devolve eventos compactos só do ponto de vista do dono: o que entrou e saiu (SOL e tokens), de onde, e a taxa paga.
// Até 300 transações (3 páginas). Guardado 10 min no cache da borda. Sem chave da Helius, responde 503.

import { rpcList, type KindsEnv } from './kinds'

export type BookEvent = [ts: number, kind: 'swap' | 'receive' | 'send' | 'burn' | 'nft' | 'other', source: string, sol: number, fee: number, tokens: [string, number][], other: string, sig: string]
export type Book = { at: string; events: BookEvent[]; more: boolean; symbols: Record<string, string> }

function heliusKey(env: KindsEnv): string | null {
  for (const u of rpcList(env)) {
    try {
      const url = new URL(u)
      if (url.host.endsWith('helius-rpc.com') && url.searchParams.get('api-key')) return url.searchParams.get('api-key')
    } catch {
      // ignore
    }
  }
  return null
}

type Tx = {
  signature: string
  timestamp: number
  type: string
  source: string
  fee: number
  feePayer: string
  nativeTransfers?: { fromUserAccount: string; toUserAccount: string; amount: number }[]
  tokenTransfers?: { fromUserAccount: string; toUserAccount: string; tokenAmount: number; mint: string }[]
}

function toEvent(tx: Tx, me: string): BookEvent {
  const fee = tx.feePayer === me ? tx.fee / 1e9 : 0
  let sol = 0
  let other = ''
  let biggest = 0
  for (const n of tx.nativeTransfers ?? []) {
    if (n.toUserAccount === me && n.fromUserAccount !== me) sol += n.amount / 1e9
    if (n.fromUserAccount === me && n.toUserAccount !== me) sol -= n.amount / 1e9
  }
  const tk = new Map<string, number>()
  for (const t of tx.tokenTransfers ?? []) {
    const amt = Number(t.tokenAmount) || 0
    if (t.toUserAccount === me && t.fromUserAccount !== me) {
      tk.set(t.mint, (tk.get(t.mint) ?? 0) + amt)
      if (amt > biggest) ((biggest = amt), (other = t.fromUserAccount || ''))
    }
    if (t.fromUserAccount === me && t.toUserAccount !== me) {
      tk.set(t.mint, (tk.get(t.mint) ?? 0) - amt)
      if (!other) other = t.toUserAccount || ''
    }
  }
  const tokens = [...tk].filter(([, v]) => Math.abs(v) > 1e-9)
  const ins = tokens.some(([, v]) => v > 0) || sol > 0.0005
  const outs = tokens.some(([, v]) => v < 0) || sol < -0.0005
  const ty = tx.type || ''
  let kind: BookEvent[1] = 'other'
  if (ty === 'SWAP' || ty === 'BUY' || ty === 'SELL' || (ins && outs && tokens.length)) kind = 'swap'
  else if (ty.startsWith('BURN')) kind = 'burn'
  else if (ty.startsWith('NFT') || ty.startsWith('COMPRESSED_NFT')) kind = 'nft'
  else if (ins && !outs) kind = 'receive'
  else if (outs && !ins) kind = 'send'
  if (kind === 'swap') other = ''
  if (!other) {
    const n = (tx.nativeTransfers ?? []).find((x) => (kind === 'receive' ? x.toUserAccount === me : x.fromUserAccount === me) && x.amount > 0)
    if (n && kind !== 'swap') other = kind === 'receive' ? n.fromUserAccount : n.toUserAccount
  }
  const round = (v: number) => Number(v.toPrecision(6))
  return [tx.timestamp, kind, (tx.source || '').slice(0, 24), round(sol), round(fee), tokens.slice(0, 6).map(([m, v]) => [m, round(v)]), other, (tx.signature || '').slice(0, 24)]
}

export async function walletBook(env: KindsEnv, ctx: ExecutionContext, me: string): Promise<Book | null> {
  const key = heliusKey(env)
  if (!key) return null
  const cacheKey = new Request(`https://cache.local/book3/${me}`)
  const hit = await caches.default.match(cacheKey)
  if (hit) return (await hit.json()) as Book
  const events: BookEvent[] = []
  let before = ''
  let more = false
  for (let page = 0; page < 3; page++) {
    const r = await fetch(`https://api-mainnet.helius-rpc.com/v0/addresses/${me}/transactions?api-key=${key}&limit=100${before ? `&before=${before}` : ''}`)
    if (!r.ok) {
      if (!page) throw new Error(`helius ${r.status}`)
      break
    }
    const txs = (await r.json()) as Tx[]
    for (const tx of txs) events.push(toEvent(tx, me))
    if (txs.length < 100) break
    before = txs[txs.length - 1].signature
    more = page === 2
  }
  // Símbolos de todos os tokens do livro numa chamada só (DAS getAssetBatch, até 1000 por vez; usamos 300).
  const symbols: Record<string, string> = {}
  const mints = [...new Set(events.flatMap((e) => e[5].map((x) => x[0])))].slice(0, 300)
  if (mints.length) {
    try {
      const r = await fetch(`https://mainnet.helius-rpc.com/?api-key=${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAssetBatch', params: { ids: mints } }) })
      const j = (await r.json()) as { result?: ({ id: string; content?: { metadata?: { symbol?: string } }; token_info?: { symbol?: string } } | null)[] }
      for (const a of j.result ?? []) {
        const sym = (a?.token_info?.symbol || a?.content?.metadata?.symbol || '').replace(/[^\p{L}\p{N}$._-]/gu, '').slice(0, 12)
        if (a && sym) symbols[a.id] = sym
      }
    } catch {
      // sem símbolos: o app mostra o começo do endereço
    }
  }
  const book: Book = { at: new Date().toISOString(), events, more, symbols }
  ctx.waitUntil(caches.default.put(cacheKey, new Response(JSON.stringify(book), { headers: { 'cache-control': 'max-age=600' } })))
  return book
}
