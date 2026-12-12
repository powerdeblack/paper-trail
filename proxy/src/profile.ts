// Profile linked to a wallet. The wallet is the account: no password, no e-mail.
//
// 1. POST /auth/challenge                    -> Sign In With Solana fields with a nonce (valid 5 min).
// 2. The wallet connects and signs the SIWS text in one screen (never a transaction).
// 3. POST /auth/verify {address, message (signed bytes, base64), signature}
//    -> the Ed25519 signature is checked against the address (the address IS the public key)
//    -> a session token (HMAC, 30 days) for that address only.
// 4. GET / PUT / DELETE /profile with "authorization: Bearer <token>".
//
// Nothing is stored for the challenge (the nonce is an HMAC of address + time), so there is
// no table to fill up. Profiles are validated field by field and rebuilt before storage.

export interface ProfileEnv {
  PROFILES: KVNamespace
  SESSION_KEY: string
}

const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const EVM = /^0x[0-9a-fA-F]{40}$/
const CHALLENGE_TTL = 5 * 60 * 1000
const SESSION_TTL = 30 * 24 * 3600 * 1000
const MAX_BODY = 200 * 1024
const MAX_PHOTO = 120 * 1024

const enc = new TextEncoder()

// ---------- encoding helpers ----------
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function b58decode(s: string): Uint8Array | null {
  let n = 0n
  for (const c of s) {
    const i = B58.indexOf(c)
    if (i < 0) return null
    n = n * 58n + BigInt(i)
  }
  const bytes: number[] = []
  while (n > 0n) {
    bytes.unshift(Number(n % 256n))
    n /= 256n
  }
  for (const c of s) {
    if (c !== '1') break
    bytes.unshift(0)
  }
  return new Uint8Array(bytes)
}
const b64u = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function hmac(key: string, data: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(data)))
}
/** Constant-time string compare. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

// ---------- challenge / session ----------
// Sign In With Solana (SIWS): the wallet connects and signs in one screen.
// The wallet builds the text from our payload; we check it is ours and fresh, then check the signature.
export const DOMAIN = 'geckobrain.gustacria.workers.dev'
export const URI = `https://${DOMAIN}`
const STATEMENT = 'Sign in to Paper Trail to sync your profile. This is not a transaction and costs nothing.'
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

/**
 * Nonce = 8 random hex + 12 hex of the issue time (ms) + 12 hex of HMAC(random|time): 32 hex, the length wallets accept
 * (Phantom drops a sign-in request with a longer nonce without a word). Nothing stored until it is used.
 * The time lives in the nonce, so the check does not depend on how the wallet rewrites the "Issued At" line.
 */
export async function challenge(env: ProfileEnv) {
  const now = Date.now()
  const r = hex(crypto.getRandomValues(new Uint8Array(4)))
  const ts = now.toString(16).padStart(12, '0')
  const mac = hex(unb64u(await hmac(env.SESSION_KEY, `n|${r}|${ts}`))).slice(0, 12)
  return { domain: DOMAIN, uri: URI, statement: STATEMENT, version: '1', chainId: 'solana:mainnet', nonce: r + ts + mac, issuedAt: new Date(now).toISOString() }
}

/** Why a sign-in was refused, for the Worker log (no address, no signature). */
let lastRefusal = ''
const refuse = (why: string) => (console.log(`siws refused: ${why}`), (lastRefusal = why), null)
/** Keeps the last few refusal reasons for a day, so a failed phone sign-in can be diagnosed. */
async function noteRefusal(env: ProfileEnv) {
  if (!lastRefusal) return
  const old = (await env.PROFILES.get('log:siws')) ?? ''
  await env.PROFILES.put('log:siws', [`${new Date().toISOString()} ${lastRefusal}`, ...old.split('\n')].slice(0, 20).join('\n'), { expirationTtl: 86400 })
  lastRefusal = ''
}

/** message: the exact signed bytes, base64. signature: base58, 64 bytes. */
export async function verify(env: ProfileEnv, address: string, messageB64: string, signature: string) {
  const r = await check(env, address, messageB64, signature)
  if (!r) await noteRefusal(env)
  return r
}

async function check(env: ProfileEnv, address: string, messageB64: string, signature: string) {
  if (!SOL.test(address) || !/^[A-Za-z0-9+/]{20,2000}={0,2}$/.test(messageB64)) return refuse('bad address or message encoding')
  const bytes = Uint8Array.from(atob(messageB64), (c) => c.charCodeAt(0))
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)
  } catch {
    return refuse('message is not utf-8')
  }
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  if (lines[0] !== `${DOMAIN} wants you to sign in with your Solana account:`) return refuse(`first line: ${lines[0]?.slice(0, 90)}`)
  if (lines[1] !== address) return refuse('address line differs')
  const field = (k: string) => {
    const hits = lines.filter((l) => l.startsWith(`${k}: `))
    return hits.length === 1 ? hits[0].slice(k.length + 2) : null
  }
  const nonce = field('Nonce')
  if (!nonce || !/^[0-9a-f]{32}$/.test(nonce)) return refuse(`nonce missing or malformed (${lines.length} lines)`)
  const age = Date.now() - parseInt(nonce.slice(8, 20), 16)
  if (!(age >= -30_000 && age <= CHALLENGE_TTL)) return refuse(`nonce age ${Math.round(age / 1000)} s`)
  const mac = hex(unb64u(await hmac(env.SESSION_KEY, `n|${nonce.slice(0, 8)}|${nonce.slice(8, 20)}`))).slice(0, 12)
  if (!same(mac, nonce.slice(20))) return refuse('nonce not issued by this server')

  const pub = b58decode(address)
  const sig = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(signature) ? b58decode(signature) : null
  if (!pub || pub.length !== 32 || !sig || sig.length !== 64) return refuse(`signature length ${sig?.length ?? 'invalid'}`)
  const key = await crypto.subtle.importKey('raw', pub, { name: 'Ed25519' }, false, ['verify'])
  if (!(await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, bytes))) return refuse('signature does not match')

  // Each nonce works once. The same signed message may be sent again for 2 minutes:
  // phones often lose the answer to the first try when the wallet hands control back.
  const sigHash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', sig)))
  const seen = await env.PROFILES.get(`n:${nonce}`)
  if (seen) {
    const [h, at] = seen.split('|')
    if (!(h === sigHash && Date.now() - Number(at) <= 120_000)) return refuse('nonce already used')
  } else await env.PROFILES.put(`n:${nonce}`, `${sigHash}|${Date.now()}`, { expirationTtl: 900 })

  const payload = b64u(enc.encode(JSON.stringify({ a: address, e: Date.now() + SESSION_TTL })))
  return { token: `${payload}.${await hmac(env.SESSION_KEY, `s|${payload}`)}` }
}

/** Returns the wallet address the session token belongs to, or null. */
export async function session(env: ProfileEnv, req: Request): Promise<string | null> {
  const h = req.headers.get('authorization') ?? ''
  const m = /^Bearer ([A-Za-z0-9_-]{10,200})\.([A-Za-z0-9_-]{43})$/.exec(h)
  if (!m) return null
  if (!same(await hmac(env.SESSION_KEY, `s|${m[1]}`), m[2])) return null
  try {
    const p = JSON.parse(new TextDecoder().decode(unb64u(m[1]))) as { a: string; e: number }
    return SOL.test(p.a) && p.e > Date.now() ? p.a : null
  } catch {
    return null
  }
}

// ---------- profile validation ----------
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : '')
const isAddr = (a: unknown): a is string => typeof a === 'string' && (SOL.test(a) || EVM.test(a))

export type CloudProfile = {
  name: string
  photo?: string
  lang: 'en' | 'pt' | 'es'
  wallets: { address: string; label: string; network: 'solana' | 'ronin' }[]
  follows: { address: string; label: string }[]
  /** The user's own labels for other people's wallets. */
  notes: Record<string, { label: string; note?: string }>
  /** Tokens the user starred. */
  stars: { address: string; symbol: string; name: string; note?: string }[]
  /** The user's own labels on their purchases: token address → group name. */
  tags: Record<string, string>
  alerts: Record<string, boolean>
  updatedAt: number
}

/** Rebuilds a profile from untrusted JSON, keeping only valid fields. Returns null if it cannot. */
export function clean(input: unknown): CloudProfile | null {
  if (!input || typeof input !== 'object') return null
  const p = input as Record<string, unknown>
  const photo = typeof p.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(p.photo) && p.photo.length <= MAX_PHOTO ? p.photo : undefined
  const lang = p.lang === 'pt' || p.lang === 'es' ? p.lang : 'en'
  const wallets = (Array.isArray(p.wallets) ? p.wallets : [])
    .filter((w): w is Record<string, unknown> => !!w && typeof w === 'object' && isAddr((w as Record<string, unknown>).address))
    .slice(0, 20)
    .map((w) => ({ address: w.address as string, label: str(w.label, 40), network: (w.network === 'ronin' ? 'ronin' : 'solana') as 'solana' | 'ronin' }))
  const follows = (Array.isArray(p.follows) ? p.follows : [])
    .filter((w): w is Record<string, unknown> => !!w && typeof w === 'object' && isAddr((w as Record<string, unknown>).address))
    .slice(0, 20)
    .map((w) => ({ address: w.address as string, label: str(w.label, 40) }))
  const notes: Record<string, { label: string; note?: string }> = {}
  if (p.notes && typeof p.notes === 'object' && !Array.isArray(p.notes))
    for (const [a, v] of Object.entries(p.notes as Record<string, unknown>).slice(0, 100)) {
      if (!isAddr(a) || !v || typeof v !== 'object') continue
      const o = v as Record<string, unknown>
      const label = str(o.label, 40)
      const note = str(o.note, 200)
      if (label || note) notes[a] = { label, ...(note ? { note } : {}) }
    }
  const stars = (Array.isArray(p.stars) ? p.stars : [])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as Record<string, unknown>).address === 'string' && SOL.test((x as Record<string, unknown>).address as string))
    .slice(0, 50)
    .map((x) => {
      const note = str(typeof x.note === "string" ? x.note.replace(/\s+/g, " ") : "", 500)
      return { address: x.address as string, symbol: str(x.symbol, 20), name: str(x.name, 40), ...(note ? { note } : {}) }
    })
  const tags: Record<string, string> = {}
  if (p.tags && typeof p.tags === 'object' && !Array.isArray(p.tags))
    for (const [a, v] of Object.entries(p.tags as Record<string, unknown>).slice(0, 200)) {
      const l = str(v, 24)
      if ((SOL.test(a) || isAddr(a)) && l) tags[a] = l
    }
  const alerts: Record<string, boolean> = {}
  if (p.alerts && typeof p.alerts === 'object')
    for (const [k, v] of Object.entries(p.alerts as Record<string, unknown>).slice(0, 10)) if (/^[a-zA-Z]{1,20}$/.test(k) && typeof v === 'boolean') alerts[k] = v
  const updatedAt = typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? Math.min(p.updatedAt, Date.now()) : Date.now()
  return { name: str(p.name, 40), ...(photo ? { photo } : {}), lang, wallets, follows, notes, stars, tags, alerts, updatedAt }
}

export async function readBody(req: Request): Promise<unknown> {
  const len = Number(req.headers.get('content-length') ?? '0')
  if (len > MAX_BODY) throw new Error('too large')
  const text = await req.text()
  if (text.length > MAX_BODY) throw new Error('too large')
  return JSON.parse(text)
}
