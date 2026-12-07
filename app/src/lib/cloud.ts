/**
 * Perfil na nuvem, ligado à carteira. A carteira é a conta: sem e-mail, sem senha.
 *
 * Entrar (Sign In With Solana): o servidor manda os campos com um código único → a carteira conecta
 * e assina numa tela só (não é transação) → o servidor confere a assinatura e o código → sessão de 30 dias.
 * A sessão fica no armazenamento seguro do Android (Keystore). Só ela lê ou grava o perfil.
 */
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const PROXY = process.env.EXPO_PUBLIC_PROXY_URL
const TOKEN_KEY = 'papertrail.session.v1'
export const cloudOn = !!PROXY

export type CloudProfile = {
  name: string
  photo?: string
  lang: 'en' | 'pt' | 'es'
  wallets: { address: string; label: string; network: string }[]
  follows: { address: string; label: string }[]
  notes?: Record<string, { label: string; note?: string }>
  stars?: { address: string; symbol: string; name: string; note?: string }[]
  tags?: Record<string, string>
  alerts: Record<string, boolean>
  updatedAt: number
}

let memToken: string | null = null
export async function getToken(): Promise<string | null> {
  if (Platform.OS === 'web') return memToken
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY)
  } catch {
    return null
  }
}
async function setToken(v: string | null) {
  if (Platform.OS === 'web') return void (memToken = v)
  try {
    if (v) await SecureStore.setItemAsync(TOKEN_KEY, v)
    else await SecureStore.deleteItemAsync(TOKEN_KEY)
  } catch {}
}
export const forgetSession = () => setToken(null)

async function call<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 15000)
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (init.token) headers.authorization = `Bearer ${init.token}`
  const r = await fetch(`${PROXY}${path}`, { ...init, headers, signal: ctl.signal }).finally(() => clearTimeout(timer))
  if (r.status === 401) {
    if (init.token) await setToken(null)
    throw new Error('401')
  }
  if (!r.ok) throw new Error(String(r.status))
  return (await r.json()) as T
}

export type SignInFields = { domain: string; uri: string; statement: string; version: string; chainId: string; nonce: string; issuedAt: string }

/** Campos do "Entrar com Solana" (o servidor gera o código único e depois confere). */
export const challenge = () => call<SignInFields>('/auth/challenge', { method: 'POST', body: '{}' })

/** Manda os bytes assinados (base64) e a assinatura (base58); se o servidor aceitar, guarda a sessão. */
export async function verify(address: string, messageB64: string, signature: string) {
  const r = await call<{ token: string }>('/auth/verify', { method: 'POST', body: JSON.stringify({ address, message: messageB64, signature }) })
  await setToken(r.token)
}

export async function pull(): Promise<CloudProfile | null> {
  const token = await getToken()
  if (!token) return null
  return (await call<{ profile: CloudProfile | null }>('/profile', { token })).profile
}

export async function push(p: CloudProfile) {
  const token = await getToken()
  if (!token) return false
  await call('/profile', { method: 'PUT', token, body: JSON.stringify(p) })
  return true
}

/** Apaga o perfil do servidor e encerra a sessão. */
export async function erase() {
  const token = await getToken()
  if (token) await call('/profile', { method: 'DELETE', token })
  await setToken(null)
}

export type CommunityCount = { tags: Record<string, number>; seeker?: Record<string, number>; watch: number }

/** Contagens públicas da comunidade (etiquetas e quantos estão de olho), até 30 endereços. */
export async function communityCounts(targets: string[]): Promise<Record<string, CommunityCount>> {
  if (!PROXY || !targets.length) return {}
  const r = await fetch(`${PROXY}/community?t=${targets.slice(0, 30).join(',')}`)
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}

/** Meu número de investigador e minhas etiquetas (precisa estar com a sessão). */
export async function me(): Promise<{ member: number | null; votes: Record<string, string> } | null> {
  const token = await getToken()
  if (!token) return null
  const r = await call<{ member?: number | null; votes?: Record<string, string> }>('/profile', { token })
  return { member: r.member ?? null, votes: r.votes ?? {} }
}

/** Marca (ou desmarca, com null) uma etiqueta num token ou carteira. */
export async function voteOn(target: string, tag: string | null) {
  const token = await getToken()
  if (!token) throw new Error('signin')
  return call<{ counts: CommunityCount; mine: string | null }>('/community/vote', { method: 'POST', token, body: JSON.stringify({ target, tag }) })
}
