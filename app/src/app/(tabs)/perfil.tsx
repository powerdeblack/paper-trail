import { getBase58Decoder, getBase64Decoder, getBase64Encoder } from '@solana/kit'
import { Cover } from '../../components/Cover'
import { forgetBooks } from '../../lib/data'
import { Anchor, SectionScroll } from '../../components/Sections'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { useState } from 'react'
import { ActivityIndicator, Image, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { pasted } from '../../components/TokenSearch'
import { Body, Button, Card, Foot, Mono, SectionHead, Stamp, Tap } from '../../components/ui'
import { short, tick } from '../../lib/analysis'
import { NETWORK_NAME, cg } from '../../lib/data'
import { LANGS, loc, t } from '../../lib/i18n'
import * as cloud from '../../lib/cloud'
import { useProfile } from '../../lib/profile'
import { Badges } from '../../components/Badges'
import { Notebook } from '../../components/Notebook'
import { useMobileWallet } from '../../lib/wallet'
import { useMember } from '../../lib/community'
import { useSeeker } from '../../lib/seeker'
import { C, F, S, TS } from '../../theme'

const RULES = [
  { id: 'creator', t: 'O criador de um token meu vender', s: 'qualquer venda do criador depois de graduar', on: true },
  { id: 'liq', t: 'A liquidez de um token meu cair', s: 'mais de 30% em 24h', on: true },
  { id: 'whale', t: 'Uma das 10 maiores carteiras vender', s: 'mais de 5% do total do token', on: true },
  { id: 'exit', t: 'Meu valor de saída cair', s: 'mais de 20% contra ontem', on: false },
]
const isAddr = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)

/** Texto no formato do "Entrar com Solana" (SIWS), igual ao que a carteira monta. */
function siwsText(f: cloud.SignInFields, address: string) {
  return `${f.domain} wants you to sign in with your Solana account:\n${address}\n\n${f.statement}\n\nURI: ${f.uri}\nVersion: ${f.version}\nChain ID: mainnet\nNonce: ${f.nonce}\nIssued At: ${f.issuedAt}`
}

/** Campos locais, para entrar só neste aparelho quando o servidor não responde. */
function localFields(): cloud.SignInFields {
  const n = Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')
  return { domain: 'geckobrain.gustacria.workers.dev', uri: 'https://geckobrain.gustacria.workers.dev', statement: t('Esta carteira é minha e entra no meu dossiê.'), version: '1', chainId: 'solana:mainnet', nonce: n, issuedAt: new Date().toISOString() }
}

/**
 * Conecta e assina numa tela só da carteira ("Entrar com Solana", padrão do Mobile Wallet Adapter).
 * Não é transação: não custa nada e não move fundos. Se a carteira não tiver esse recurso,
 * faz o mesmo numa única sessão: autoriza e assina a mensagem no mesmo formato.
 * Devolve endereço, assinatura (base58) e se a nuvem aceitou.
 */
export function useWalletSignIn() {
  const { signIn, connect, signMessages } = useMobileWallet() as any
  return async () => {
    let fields: cloud.SignInFields | null = null
    if (cloud.cloudOn) fields = await cloud.challenge().catch(() => null)
    const f = fields ?? localFields()
    let address: string
    let bytes: Uint8Array
    let sig: Uint8Array
    try {
      const r = await signIn({ domain: f.domain, uri: f.uri, statement: f.statement, version: f.version, chainId: f.chainId, nonce: f.nonce, issuedAt: f.issuedAt })
      address = String(r.account.address)
      bytes = r.signedMessage
      sig = r.signature
    } catch (e: any) {
      if (/declin|cancel|reject|denied/i.test(String(e?.message))) throw e
      // Carteira sem "Entrar com Solana": conecta pela biblioteca (que guarda a autorização e a reaproveita
      // nas próximas vezes, sem pedir de novo) e assina a mesma frase como mensagem.
      const acc = await connect()
      const addr = String(acc.address)
      const msg = new TextEncoder().encode(siwsText(f, addr))
      const [signed] = await signMessages([msg])
      const raw: Uint8Array = typeof signed === 'string' ? (getBase64Encoder().encode(signed) as Uint8Array) : signed
      address = addr
      bytes = msg
      sig = raw.slice(-64)
    }
    const signature = getBase58Decoder().decode(sig)
    let synced = false
    if (fields) {
      try {
        await cloud.verify(address, getBase64Decoder().decode(bytes), signature)
        synced = true
      } catch {}
    }
    return { address, signature, synced }
  }
}

/** Foto pequena (256 px, JPEG) guardada no próprio perfil, para viajar com ele para outro aparelho. */
async function smallPhoto(uri: string) {
  const ctx = ImageManipulator.manipulate(uri)
  ctx.resize({ width: 256, height: 256 })
  const img = await ctx.renderAsync()
  const out = await img.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true })
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : out.uri
}

const ALERTS_READY = false

export default function Perfil() {
  const insets = useSafeAreaInsets()
  const [forgot, setForgot] = useState(false)
  const { profile, update, addWallet, removeWallet, signIn, signOut, eraseCloud, cloudState } = useProfile()
  const mw = useMobileWallet() as any
  const walletSignIn = useWalletSignIn()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [addr, setAddr] = useState('')
  const [label, setLabel] = useState('')
  const owner = profile.wallets.find((w) => w.address === profile.owner)
  const member = useMember()
  const seeker = useSeeker(owner?.address)

  async function enter() {
    setBusy(true)
    setErr('')
    try {
      const r = await walletSignIn()
      await signIn(r.address, r.signature, r.synced)
    } catch (e: any) {
      setErr(t('A carteira não assinou. Tente de novo.') + (e?.message ? ` (${e.message})` : ''))
    } finally {
      setBusy(false)
    }
  }

  async function pickPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 })
    if (r.canceled || !r.assets[0]) return
    try {
      update({ photo: await smallPhoto(r.assets[0].uri) })
    } catch {
      update({ photo: r.assets[0].uri })
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <SectionScroll contentContainerStyle={{ paddingTop: S.s, paddingHorizontal: S.xl - 4, paddingBottom: S.xl }} keyboardShouldPersistTaps="handled">
        <Cover name="perfil" top={S.xs} />
        <Text style={{ fontFamily: F.serif, fontSize: TS.h1, color: C.ink, letterSpacing: -0.5 }}>{t('Perfil')}</Text>

        {/* Quem é você */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.l, marginTop: S.l }}>
          <Tap onPress={pickPhoto} accessibilityLabel={t('Trocar foto')} style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 1, borderColor: C.ink, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            {profile.photo ? (
              <Image source={{ uri: profile.photo }} style={{ width: 76, height: 76 }} />
            ) : (
              <Text style={{ fontFamily: F.serif, fontSize: 30, color: C.ink }}>{(profile.name || 'P').slice(0, 1).toUpperCase()}</Text>
            )}
          </Tap>
          <View style={{ flex: 1 }}>
            <Mono size={TS.label}>{t('NOME')}</Mono>
            <TextInput
              value={profile.name}
              onChangeText={(v) => update({ name: v })}
              placeholder={t('Como quer ser chamado')}
              placeholderTextColor={C.mute}
              style={{ fontFamily: F.serifSemi, fontSize: 20, color: C.ink, borderBottomWidth: 1, borderBottomColor: C.ink, paddingVertical: 4 }}
            />
            <Tap onPress={pickPhoto} style={{ marginTop: S.xs, alignSelf: 'flex-start' }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, textDecorationLine: 'underline' }}>{profile.photo ? t('Trocar foto') : t('Escolher foto')} ›</Text>
            </Tap>
          </View>
        </View>

        {/* Entrar com a carteira */}
        <Anchor id="signin" label={t('Entrar')} sub={t('Sua carteira, nome e foto')} />
        <SectionHead title={t('ENTRAR')} />
        {owner ? (
          <Card style={{ borderColor: C.green, borderWidth: 1 }}>
            <Stamp text={t('ASSINADO PELA CARTEIRA')} color={C.green} rotate={-2} />
            <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink, marginTop: S.s }}>{owner.label} · {short(owner.address)}</Text>
            <Mono size={TS.label}>{t('assinatura')} {owner.signed?.slice(0, 8)}…{owner.signed?.slice(-6)}</Mono>
            {member ? (
              <Text style={{ fontFamily: F.serif, fontSize: 20, color: C.ink, marginTop: S.s }}>
                {t('Investigador nº {n}', { n: member })} <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.mute }}>{t('da comunidade Paper Trail')}</Text>
              </Text>
            ) : null}
            {seeker ? (
              <View style={{ marginTop: S.s, flexDirection: 'row', alignItems: 'center', gap: S.s, flexWrap: 'wrap' }}>
                <Stamp text={t('INVESTIGADOR SEEKER')} color={C.purple} rotate={-1} />
                <Mono size={TS.label} color={C.purple} bold>{t('SEEKER GENESIS TOKEN Nº {n}', { n: seeker.toLocaleString(loc()) })}</Mono>
                <Body size={12} color={C.mute} style={{ width: '100%' }}>{t('Esta carteira tem o Token Gênesis do celular Seeker, conferido na rede Solana.')}</Body>
              </View>
            ) : null}
            <View style={{ marginTop: S.s, paddingTop: S.s, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed' }}>
              <Mono size={TS.label} color={cloudState === 'error' ? C.red : cloudState === 'off' ? C.mute : C.green}>
                {cloudState === 'saved'
                  ? `☁ ${t('PERFIL SALVO NA NUVEM, LIGADO A ESTA CARTEIRA')}`
                  : cloudState === 'saving'
                    ? `☁ ${t('SALVANDO NA NUVEM…')}`
                    : cloudState === 'error'
                      ? `☁ ${t('NÃO CONSEGUI SALVAR NA NUVEM. TENTO DE NOVO NA PRÓXIMA MUDANÇA.')}`
                      : `☁ ${t('SÓ NESTE APARELHO. ENTRE DE NOVO PARA SALVAR NA NUVEM.')}`}
              </Mono>
              <Body size={12} color={C.mute} style={{ marginTop: 2 }}>
                {t('Em outro celular, entre com esta mesma carteira e o perfil volta. Só quem assina com ela consegue ler.')}
              </Body>
            </View>
            <View style={{ flexDirection: 'row', gap: S.l, marginTop: S.s, flexWrap: 'wrap' }}>
              {cloudState === 'off' ? (
                <Tap onPress={enter}>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, textDecorationLine: 'underline' }}>{t('Entrar de novo')} ›</Text>
                </Tap>
              ) : null}
              <Tap onPress={() => {
                // Sair também apaga a autorização guardada da carteira: a próxima conexão pede aprovação de novo.
                mw.disconnect?.().catch(() => {})
                signOut()
              }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, textDecorationLine: 'underline' }}>{t('Sair')} ›</Text>
              </Tap>
              {cloudState !== 'off' ? (
                <Tap
                  onPress={async () => {
                    setBusy(true)
                    try {
                      await eraseCloud()
                    } catch {
                      setErr(t('Não consegui apagar agora. Tente de novo.'))
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, textDecorationLine: 'underline' }}>{t('Apagar da nuvem')} ›</Text>
                </Tap>
              ) : null}
            </View>
            {busy ? <ActivityIndicator color={C.ink} style={{ marginTop: S.s }} /> : null}
            {err ? <Body size={TS.small} color={C.red} style={{ marginTop: S.s }}>{err}</Body> : null}
          </Card>
        ) : (
          <>
            <Body>{t('Assine uma mensagem com a carteira do celular: não é transação, não custa nada, não move fundos. Sem e-mail, sem senha.')}</Body>
            <Body size={TS.small} color={C.mute} style={{ marginTop: S.xs }}>{t('O perfil fica ligado à carteira e volta em qualquer celular.')}</Body>
            <View style={{ marginTop: S.m }}>{busy ? <ActivityIndicator color={C.ink} /> : <Button label={t('Conectar e assinar')} onPress={enter} />}</View>
            {err ? <Body size={TS.small} color={C.red} style={{ marginTop: S.s }}>{err}</Body> : null}
          </>
        )}

        {/* Dossiê */}
        <Anchor id="dossie" label={t('Meu dossiê')} sub={t('Tudo o que você já investigou')} />
        <SectionHead title={t('MEU DOSSIÊ')} right={String(profile.wallets.length)} />
        {profile.wallets.length === 0 ? <Body color={C.mute}>{t('Nenhuma carteira ainda. Entre com a carteira ou cole um endereço abaixo.')}</Body> : null}
        {profile.wallets.map((w) => (
          <View key={w.address} style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: S.s, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
            <View style={{ flex: 1 }}>
              <TextInput
                value={w.label}
                onChangeText={(v) => addWallet(w.address, v)}
                style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink, padding: 0 }}
                accessibilityLabel={t('Nome da carteira')}
              />
              <Mono size={TS.label}>
                {NETWORK_NAME[w.network]} · {short(w.address)}
                {w.signed ? ` · ✓ ${t('assinada')}` : ''}
              </Mono>
            </View>
            <Tap onPress={() => removeWallet(w.address)} accessibilityLabel={t('Tirar do dossiê')} hitSlop={8}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, textDecorationLine: 'underline' }}>{t('Tirar')}</Text>
            </Tap>
          </View>
        ))}
        <Body size={TS.small} color={C.mute} style={{ marginTop: S.m }}>{t('Juntar outra carteira (só leitura)')}</Body>
        <TextInput
          value={addr}
          onChangeText={(v) => setAddr(pasted(v))}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={t('Endereço da carteira')}
          placeholderTextColor={C.mute}
          style={{ marginTop: S.xs, borderWidth: 1, borderColor: C.ink, borderRadius: 14, padding: S.m, fontFamily: F.mono, fontSize: 13, color: C.ink, backgroundColor: C.card }}
        />
        <TextInput
          value={label}
          onChangeText={setLabel}
          placeholder={t('Nome (ex.: Jogos)')}
          placeholderTextColor={C.mute}
          style={{ marginTop: S.s, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: S.m, fontFamily: F.sans, fontSize: 14, color: C.ink, backgroundColor: C.card }}
        />
        <View style={{ marginTop: S.s }}>
          <Button
            dark={false}
            label={t('Juntar ao dossiê')}
            onPress={async () => {
              const a = addr.trim()
              if (!isAddr(a)) return setErr(t('Endereço inválido. Cole um endereço de carteira da Solana.'))
              setErr('')
              // Endereço de token não é carteira: avisa em vez de juntar ao dossiê uma carteira vazia.
              const tok = await cg<any>(`/onchain/networks/solana/tokens/${a}/info`).catch(() => null)
              const sym = tok?.data?.attributes?.symbol
              if (sym) return setErr(t('Este endereço é do token {s}, não de uma carteira.', { s: tick(String(sym)) }))
              addWallet(a, label.trim())
              setAddr('')
              setLabel('')
            }}
          />
        </View>

        {/* Idioma */}
        <Anchor id="badges" label={t('Insígnias')} sub={t('Seus níveis de investigador')} />
        <Badges member={member} seeker={seeker} signed={!!owner} />
        <Anchor id="notebook" label={t('Carteiras apontadas')} sub={t('Carteiras que você marcou para seguir')} />
        <Notebook />

        <Anchor id="settings" label={t('Ajustes')} sub={t('Idioma, dados e conta')} />
        <SectionHead title={t('IDIOMA')} />
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          {LANGS.map((l) => {
            const on = l.id === profile.lang
            return (
              <Tap key={l.id} onPress={() => update({ lang: l.id })} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ paddingHorizontal: S.m, paddingVertical: S.s, borderRadius: 12, borderWidth: 1, borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent' }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: on ? C.paper : C.ink }}>{l.name}</Text>
              </Tap>
            )
          })}
        </View>

        {/* Alertas: escondidos até os avisos no celular existirem de verdade. */}
        {ALERTS_READY ? (<>
        <SectionHead title={t('ALERTAS')} />
        {RULES.map((r) => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 14.5, color: C.ink }}>{t(r.t)}</Text>
              <Body size={12} color={C.mute}>{t(r.s)}</Body>
            </View>
            <Switch
              value={profile.alerts[r.id] ?? r.on}
              onValueChange={(v) => update({ alerts: { ...profile.alerts, [r.id]: v } })}
              trackColor={{ true: C.ink, false: C.line }}
              thumbColor={C.paper}
            />
          </View>
        ))}
        <Body size={TS.small} color={C.mute} style={{ marginTop: S.s }}>
          {t('Os avisos no celular chegam na próxima versão. As regras já ficam salvas.')}
        </Body>
        </>) : null}
        <SectionHead title={t('HISTÓRICO GUARDADO')} />
        <Body size={TS.small}>{t('O livro de cada carteira fica neste celular e cresce a cada visita, mesmo quando a rede esquece as transações antigas.')}</Body>
        <Tap
          onPress={() => {
            forgetBooks().then(() => setForgot(true)).catch(() => {})
          }}
          accessibilityRole="button"
          style={{ paddingVertical: 8 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, textDecorationLine: 'underline' }}>{forgot ? t('Histórico apagado deste celular.') : t('Apagar o histórico guardado') + ' ›'}</Text>
        </Tap>
        <Foot coingecko={false}>{t('SALVO NESTE APARELHO E, SE VOCÊ ENTRAR, NA NUVEM LIGADO À CARTEIRA · O PAPER TRAIL NÃO GUARDA CHAVES')}</Foot>
      </SectionScroll>
    </View>
  )
}
