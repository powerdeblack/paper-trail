// Web build (used only to preview screens): the mobile wallet adapter is Android-only.
import type { ReactNode } from 'react'

export function WalletProvider({ children }: { children: ReactNode }) {
  return <>{children}</>
}
export function useMobileWallet() {
  return {
    account: undefined as { address: string } | undefined,
    connect: async () => undefined,
    signIn: async (_p: unknown): Promise<{ account: { address: string }; signedMessage: Uint8Array; signature: Uint8Array }> => {
      throw new Error('Assinatura só no Android')
    },
    signMessages: async (_m: Uint8Array[]): Promise<Uint8Array[]> => {
      throw new Error('Assinatura só no Android')
    },
    disconnect: async () => undefined,
    signMessage: async (_m: Uint8Array): Promise<Uint8Array> => {
      throw new Error('Assinatura só no Android')
    },
    signAndSendTransaction: async (_t: unknown, _s: bigint): Promise<unknown> => {
      throw new Error('Assinatura só no Android')
    },
  }
}
export const IDENTITY = { name: 'Paper Trail', uri: 'https://geckobrain.gustacria.workers.dev', icon: 'icon.png' }
export async function transact<T>(_cb: (w: any) => Promise<T>): Promise<T> {
  throw new Error('Assinatura só no Android')
}
