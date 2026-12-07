/**
 * Links para fora do app. Só abre https e só para os sites que o app conhece:
 * um endereço ou hash malformado vindo da API nunca vira um link para outro lugar.
 */
import { Linking } from 'react-native'

const ALLOWED = new Set(['solscan.io', 'app.roninchain.com', 'jup.ag', 'www.coingecko.com', 'pump.fun', 'x.com', 'www.geckoterminal.com'])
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

/** Página do token na GeckoTerminal (CoinGecko), para o post levar aos dados de origem. */
export function tokenUrl(token: string) {
  return SAFE_ID.test(token) ? `https://www.geckoterminal.com/solana/tokens/${token}` : null
}

/** Tamanho do post como o X conta: link = 23, emoji e ideogramas = 2. */
export function xLength(text: string) {
  const noUrl = text.replace(/https?:\/\/\S+/g, 'x'.repeat(23))
  return [...noUrl].reduce((n, ch) => n + (ch.codePointAt(0)! > 0x10ff ? 2 : 1), 0)
}

/** Abre o X com o post já escrito; a pessoa revisa e publica. */
export function shareOnX(text: string) {
  safeOpen(`https://x.com/intent/post?text=${encodeURIComponent(text)}`)
}

/**
 * Site do próprio projeto (site, whitepaper, redes). O domínio pode ser qualquer um, então só abre https
 * sem usuário/senha na URL, e quem chama mostra o domínio antes do toque.
 */
export function projectHost(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' || u.username || u.password || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return null
    return u.hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}
export function openProject(url: string) {
  if (projectHost(url)) Linking.openURL(new URL(url).toString()).catch(() => {})
}
