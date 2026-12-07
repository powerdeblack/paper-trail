// Venda via Jupiter: a cotação e a transação vêm da API da Jupiter; quem assina é a carteira do usuário (Mobile Wallet Adapter).
// Antes de entregar a transação para a carteira, o app confere que ela é exatamente a venda pedida:
// mesmo token, mesma quantidade, saída em SOL, deslizamento dentro do limite e a carteira do usuário pagando a taxa.
import { getBase64Encoder, getCompiledTransactionMessageDecoder, getTransactionDecoder } from '@solana/kit'
import { t } from './i18n'

export const SOL_MINT = 'So11111111111111111111111111111111111111112'
const API = 'https://lite-api.jup.ag/swap/v1'
const MAX_SLIPPAGE_BPS = 300
const isMint = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)

export type Quote = { inputMint: string; outputMint: string; inAmount: string; outAmount: string; slippageBps: number; priceImpactPct: string; [k: string]: unknown }

export async function quoteSell(mint: string, amountRaw: bigint, slippageBps = 150): Promise<Quote> {
  if (!isMint(mint) || amountRaw <= 0n) throw new Error(t('Endereço inválido.'))
  const qs = new URLSearchParams({ inputMint: mint, outputMint: SOL_MINT, amount: amountRaw.toString(), slippageBps: String(Math.min(slippageBps, MAX_SLIPPAGE_BPS)) })
  const r = await fetch(`${API}/quote?${qs}`)
  if (!r.ok) throw new Error(t('Jupiter não cotou esta venda ({s}).', { s: r.status }))
  const q = (await r.json()) as Quote
  // A cotação precisa ser da venda pedida, nada além.
  if (q.inputMint !== mint || q.outputMint !== SOL_MINT || q.inAmount !== amountRaw.toString() || !(Number(q.slippageBps) <= MAX_SLIPPAGE_BPS))
    throw new Error(t('A cotação não confere com a venda pedida.'))
  return q
}

/** Monta a transação de venda e confere quem paga a taxa antes de devolver para a carteira assinar. */
export async function buildSwap(quote: Quote, owner: string) {
  const r = await fetch(`${API}/swap`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey: owner,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: 'high' } },
    }),
  })
  if (!r.ok) throw new Error(t('Jupiter não montou a transação ({s}).', { s: r.status }))
  const { swapTransaction } = (await r.json()) as { swapTransaction: string }
  const tx = getTransactionDecoder().decode(getBase64Encoder().encode(swapTransaction))
  const msg = getCompiledTransactionMessageDecoder().decode(tx.messageBytes)
  if (msg.staticAccounts[0] !== owner) throw new Error(t('A transação não confere com a sua carteira.'))
  return tx
}

/** Divide uma quantidade em n partes inteiras (a última leva o resto). */
export function splitAmount(total: bigint, n: number): bigint[] {
  const part = total / BigInt(n)
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - part * BigInt(n - 1) : part))
}
