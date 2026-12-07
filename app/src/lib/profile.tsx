/**
 * Perfil do usuário. Fica salvo no aparelho e, depois de entrar com a carteira, também na nuvem,
 * ligado a essa carteira: em outro celular, entrar com a mesma carteira traz o perfil de volta.
 * Entrar = conectar a carteira e assinar uma frase do servidor (sem senha, sem e-mail).
 * O dossiê são as carteiras que o usuário juntou; sem nenhuma, o app mostra carteiras de exemplo.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as cloud from './cloud'
import { resetMe } from './community'
import { View } from 'react-native'
import { networkOf } from './data'
import { setLangNow, t, type Lang } from './i18n'

export type StarToken = { address: string; symbol: string; name: string; note?: string }
export type WalletNote = { label: string; note?: string }
export type DossieWallet = { address: string; label: string; network: string; signed?: string }
export type Profile = {
  name: string
  photo?: string
  lang: Lang
  /** Carteira com que a pessoa entrou (assinou). */
  owner?: string
  wallets: DossieWallet[]
  alerts: Record<string, boolean>
  /** Carteiras seguidas em Pistas (de outras pessoas, só leitura). */
  follows: { address: string; label: string }[]
  /** Apontamentos: nome e nota que a pessoa dá a carteiras de outros. Privados, só dela. */
  notes?: Record<string, WalletNote>
  /** Tokens marcados com estrela, guardados em Mercado. */
  stars?: StarToken[]
  /** Etiquetas da pessoa nas próprias compras: endereço do token → nome do grupo ("Longo prazo", "Aposta"…). */
  tags?: Record<string, string>
  /** Hora da última mudança: na sincronização, o mais novo vence. */
  updatedAt?: number
}

/** Estado da cópia na nuvem. */
export type CloudState = 'off' | 'saving' | 'saved' | 'error'

/** O que sobe para a nuvem: nada de assinatura nem de quem é o dono (isso o servidor já sabe pela sessão). */
function toCloud(p: Profile): cloud.CloudProfile {
  return {
    name: p.name,
    ...(p.photo?.startsWith('data:image/') ? { photo: p.photo } : {}),
    lang: p.lang,
    wallets: p.wallets.map(({ address, label, network }) => ({ address, label, network })),
    follows: p.follows,
    notes: p.notes ?? {},
    stars: p.stars ?? [],
    tags: p.tags ?? {},
    alerts: p.alerts,
    updatedAt: p.updatedAt ?? Date.now(),
  }
}

const KEY = 'papertrail.profile.v1'
const EMPTY: Profile = { name: '', lang: 'en', wallets: [], alerts: {}, follows: [] }

/** Carteiras de exemplo (públicas, ativas na Solana, de pessoas comuns que negociam memecoins), mostradas enquanto o dossiê está vazio. */
export const DEMO: DossieWallet[] = [
  { address: '4DKqZuLPUjVZoYEZFPwqQHasMaMqbWuj5773xcZuf8kx', label: 'Exemplo · Solana 1', network: 'solana' },
  { address: 'h3R8RMpU7xbXpTmkwCB7WgWQDEPZp4Ea3vzdfpH6zhU', label: 'Exemplo · Solana 2', network: 'solana' },
  { address: 'B2KTP5WVdL73EsdY6baKdjBijosAwvrcoupEghXHHa8E', label: 'Exemplo · Solana 3', network: 'solana' },
]

type Ctx = {
  profile: Profile
  update: (patch: Partial<Profile>) => void
  /** Põe a carteira no dossiê (ou atualiza o rótulo e a assinatura). */
  addWallet: (address: string, label?: string, signed?: string) => void
  removeWallet: (address: string) => void
  /** Aponta uma carteira (nome e nota); vazio apaga. */
  setNote: (address: string, n: WalletNote | null) => void
  /** Liga ou desliga a estrela de um token. */
  toggleStar: (tk: StarToken) => void
  /** Anotação privada num token. Anotar também salva o token no caderno. */
  setTokenNote: (tk: StarToken, note: string) => void
  /** Põe (ou tira, com null) uma etiqueta numa compra. */
  setTag: (token: string, label: string | null) => void
  /** Entrou assinando. Com a nuvem: traz o perfil salvo (se for mais novo) ou envia o deste aparelho. */
  signIn: (address: string, signed: string, synced: boolean) => Promise<void>
  signOut: () => void
  /** Apaga o perfil da nuvem e sai. O que está neste aparelho continua. */
  eraseCloud: () => Promise<void>
  cloudState: CloudState
  follow: (address: string, label?: string) => void
  unfollow: (address: string) => void
}
const ProfileCtx = createContext<Ctx | null>(null)

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [cloudState, setCloudState] = useState<CloudState>('off')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  /** Envia para a nuvem 1,5 s depois da última mudança (digitar o nome não vira uma chamada por letra). */
  const schedulePush = useCallback((p: Profile) => {
    if (!cloud.cloudOn || !p.owner) return
    if (timer.current) clearTimeout(timer.current)
    setCloudState('saving')
    timer.current = setTimeout(() => {
      cloud
        .push(toCloud(p))
        .then((ok) => setCloudState(ok ? 'saved' : 'off'))
        .catch((e) => setCloudState(String(e?.message) === '401' ? 'off' : 'error'))
    }, 1500)
  }, [])

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => (raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY))
      .catch(() => EMPTY)
      .then(async (p: Profile) => {
        setLangNow(p.lang)
        setProfile(p)
        if (p.owner && cloud.cloudOn && (await cloud.getToken())) setCloudState('saved')
      })
  }, [])

  const save = useCallback((fn: (p: Profile) => Profile) => {
    setProfile((p) => {
      const next = { ...fn(p ?? EMPTY), updatedAt: Date.now() }
      setLangNow(next.lang)
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {})
      schedulePush(next)
      return next
    })
  }, [schedulePush])

  /** Põe no aparelho o perfil que veio da nuvem, sem disparar outro envio. */
  const adopt = useCallback((next: Profile) => {
    setLangNow(next.lang)
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {})
    setProfile(next)
  }, [])

  const v = useMemo<Ctx | null>(() => {
    if (!profile) return null
    const addWallet = (address: string, label?: string, signed?: string) =>
      save((p) => {
        const has = p.wallets.find((w) => w.address === address)
        const w: DossieWallet = {
          address,
          network: networkOf(address),
          label: label || has?.label || t('Carteira {n}', { n: p.wallets.length + 1 }),
          signed: signed ?? has?.signed,
        }
        return { ...p, wallets: has ? p.wallets.map((x) => (x.address === address ? w : x)) : [...p.wallets, w] }
      })
    return {
      profile,
      update: (patch) => save((p) => ({ ...p, ...patch })),
      addWallet,
      removeWallet: (address) => save((p) => ({ ...p, wallets: p.wallets.filter((w) => w.address !== address), owner: p.owner === address ? undefined : p.owner })),
      signIn: async (address, signed, synced) => {
        const withOwner = (p: Profile): Profile => {
          const has = p.wallets.find((w) => w.address === address)
          const w: DossieWallet = { address, network: networkOf(address), label: has?.label || t('Principal'), signed }
          return { ...p, owner: address, wallets: has ? p.wallets.map((x) => (x.address === address ? w : x)) : [w, ...p.wallets] }
        }
        resetMe()
        if (!synced) return save(withOwner)
        setCloudState('saving')
        let remote: cloud.CloudProfile | null = null
        try {
          remote = await cloud.pull()
        } catch {
          setCloudState('error')
        }
        if (remote && (remote.updatedAt ?? 0) > (profile.updatedAt ?? 0)) {
          // A nuvem tem um perfil mais novo: ele vence. As assinaturas guardadas aqui continuam.
          const signedHere = new Map(profile.wallets.map((w) => [w.address, w.signed]))
          adopt(
            withOwner({
              ...profile,
              name: remote.name,
              photo: remote.photo,
              lang: remote.lang,
              alerts: remote.alerts ?? {},
              follows: remote.follows ?? [],
              notes: remote.notes ?? {},
              stars: remote.stars ?? [],
              tags: remote.tags ?? {},
              wallets: (remote.wallets ?? []).map((w) => ({ ...w, signed: signedHere.get(w.address) })),
              updatedAt: remote.updatedAt,
            }),
          )
          setCloudState('saved')
        } else save(withOwner) // envia o deste aparelho
      },
      signOut: () => {
        if (timer.current) clearTimeout(timer.current)
        cloud.forgetSession()
        resetMe()
        setCloudState('off')
        save((p) => ({ ...p, owner: undefined }))
      },
      eraseCloud: async () => {
        if (timer.current) clearTimeout(timer.current)
        await cloud.erase()
        resetMe()
        setCloudState('off')
        save((p) => ({ ...p, owner: undefined }))
      },
      cloudState,
      follow: (address, label) =>
        save((p) => (p.follows.some((f) => f.address === address) ? p : { ...p, follows: [...p.follows, { address, label: label || '' }].slice(-20) })),
      unfollow: (address) => save((p) => ({ ...p, follows: p.follows.filter((f) => f.address !== address) })),
      setTag: (token, label) =>
        save((p) => {
          const tags = { ...(p.tags ?? {}) }
          const l = (label ?? '').trim().slice(0, 24)
          if (l) tags[token] = l
          else delete tags[token]
          return { ...p, tags: Object.fromEntries(Object.entries(tags).slice(-200)) }
        }),
      toggleStar: (tk) =>
        save((p) => {
          const stars = p.stars ?? []
          return stars.some((x) => x.address === tk.address)
            ? { ...p, stars: stars.filter((x) => x.address !== tk.address) }
            : { ...p, stars: [{ address: tk.address, symbol: tk.symbol.slice(0, 20), name: tk.name.slice(0, 40) }, ...stars].slice(0, 50) }
        }),
      setTokenNote: (tk, note) =>
        save((p) => {
          const stars = p.stars ?? []
          const text = note.trim().slice(0, 500)
          const old = stars.find((x) => x.address === tk.address)
          if (!old && !text) return p
          const row: StarToken = { address: tk.address, symbol: (old?.symbol || tk.symbol).slice(0, 20), name: (old?.name || tk.name).slice(0, 40), ...(text ? { note: text } : {}) }
          return { ...p, stars: old ? stars.map((x) => (x.address === tk.address ? row : x)) : [row, ...stars].slice(0, 50) }
        }),
      setNote: (address, n) =>
        save((p) => {
          const notes = { ...(p.notes ?? {}) }
          delete notes[address]
          const label = (n?.label ?? '').trim().slice(0, 40)
          const note = (n?.note ?? '').trim().slice(0, 200)
          if (label || note) notes[address] = { label, ...(note ? { note } : {}) }
          // Guarda no máximo 100 apontamentos (os mais recentes).
          const keys = Object.keys(notes)
          for (const k of keys.slice(0, Math.max(0, keys.length - 100))) delete notes[k]
          return { ...p, notes }
        }),
    }
  }, [profile, save, adopt, cloudState])

  if (!v) return <View style={{ flex: 1, backgroundColor: '#F1ECE2' }} />
  // key={lang}: trocar o idioma remonta o app inteiro com os textos novos.
  return (
    <ProfileCtx.Provider value={v}>
      <React.Fragment key={v.profile.lang}>{children}</React.Fragment>
    </ProfileCtx.Provider>
  )
}

export function useProfile() {
  const c = useContext(ProfileCtx)
  if (!c) throw new Error('useProfile fora do ProfileProvider')
  return c
}

/** Carteiras do dossiê: as do usuário, ou as de exemplo enquanto ele não juntou nenhuma. */
export function useDossie() {
  const { profile } = useProfile()
  const mine = profile.wallets.length > 0
  return { wallets: mine ? profile.wallets : DEMO.map((d) => ({ ...d, label: t(d.label) })), isDemo: !mine }
}

/** O nome que a pessoa deu a uma carteira: apontamento, dossiê ou carteira seguida. */
export function useWalletName() {
  const { profile } = useProfile()
  return (address: string): string => profile.notes?.[address]?.label || profile.wallets.find((w) => w.address === address)?.label || profile.follows.find((f) => f.address === address)?.label || ''
}
