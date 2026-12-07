import { createSolanaMainnet, MobileWalletProvider, useMobileWallet } from '@wallet-ui/react-native-kit'
import type { ReactNode } from 'react'

const cluster = createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' })

/** Quem pede a conexão: a carteira mostra nome, ícone e domínio, e confere o domínio do "Entrar com Solana". */
export const IDENTITY = { name: 'Paper Trail', uri: 'https://geckobrain.gustacria.workers.dev', icon: 'icon.png' }

export function WalletProvider({ children }: { children: ReactNode }) {
  return (
    <MobileWalletProvider cluster={cluster} identity={IDENTITY}>
      {children}
    </MobileWalletProvider>
  )
}
export { useMobileWallet }
export { transact } from '@wallet-ui/react-native-kit'
