/**
 * Links para fora do app. Só abre https e só para os sites que o app conhece:
 * um endereço ou hash malformado vindo da API nunca vira um link para outro lugar.
 */
import { Linking } from 'react-native'

const ALLOWED = new Set(['solscan.io', 'app.roninchain.com', 'jup.ag', 'www.coingecko.com', 'pump.fun'])
const SAFE_ID = /^[0-9A-Za-z]{20,100}$/

export function safeOpen(url: string | null) {
  if (!url) return
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' || !ALLOWED.has(u.hostname)) return
    Linking.openURL(u.toString()).catch(() => {})
  } catch {
    // URL inválida: não abre nada.
  }
}

/** Página de uma transação no explorador da rede. */
export function txUrl(net: string, hash: string) {
  if (!SAFE_ID.test(hash.replace(/^0x/, ''))) return null
  return net === 'ronin' ? `https://app.roninchain.com/tx/${hash}` : `https://solscan.io/tx/${hash}`
}

/** Carteira no explorador; com token, já filtra as transferências dele (Solana). */
export function walletUrl(net: string, wallet: string, token?: string) {
  if (!SAFE_ID.test(wallet.replace(/^0x/, ''))) return null
  if (net === 'ronin') return `https://app.roninchain.com/address/${wallet}`
  return `https://solscan.io/account/${wallet}${token && SAFE_ID.test(token) ? `?token_address=${token}#transfers` : ''}`
}
