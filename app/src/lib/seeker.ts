/**
 * Selo Seeker: confere se a carteira com que a pessoa entrou (assinando) tem um Seeker Genesis Token,
 * o token intransferível que vem com cada celular Seeker. Usa o pacote oficial da Solana Mobile, que
 * verifica cada token pela participação no grupo oficial na rede. Roda no celular, direto num nó público.
 */
import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token'
import { address, createSolanaRpc } from '@solana/kit'
import { useEffect, useState } from 'react'

const RPCS = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com']
/** null = ainda não sabe (ou a rede não respondeu); 0 = não tem; n = número do Token Gênesis. */
const cache = new Map<string, number>()

async function check(owner: string): Promise<number> {
  let last: unknown
  for (const url of RPCS) {
    try {
      const tokens = await getSeekerGenesisTokens(createSolanaRpc(url), address(owner))
      return tokens.length ? Number(tokens[0].memberNumber) : 0
    } catch (e) {
      last = e
    }
  }
  throw last
}

export function useSeeker(owner?: string) {
  const [n, setN] = useState<number | null>(owner ? cache.get(owner) ?? null : null)
  useEffect(() => {
    if (!owner) return setN(null)
    if (cache.has(owner)) return setN(cache.get(owner)!)
    let live = true
    check(owner)
      .then((v) => {
        cache.set(owner, v)
        if (live) setN(v)
      })
      .catch(() => live && setN(null))
    return () => {
      live = false
    }
  }, [owner])
  return n
}
