/**
 * Selos de uma carteira: o tipo de conta (vem da rede Solana) e o apontamento da própria pessoa
 * (um nome e uma nota que só ela vê). E o editor para apontar qualquer carteira.
 */
import { useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { t } from '../lib/i18n'
import type { KindRow } from '../lib/kinds'
import { useProfile } from '../lib/profile'
import { C, F, S } from '../theme'
import { Link, Tag, Tap } from './ui'

const NAMES: Record<string, string> = {
  wallet: 'CARTEIRA COMUM',
  pool: 'POOL',
  curve: 'CURVA',
  stake: 'STAKING',
  lock: 'BLOQUEIO',
  multisig: 'MULTISIG',
  program: 'PROGRAMA',
  vault: 'CONTA DE PROGRAMA',
  exchange: 'CORRETORA',
}
const COLORS: Record<string, string> = { pool: C.purple, curve: C.purple, stake: C.green, lock: C.gold, multisig: C.ink, program: C.ink, vault: C.mute, exchange: C.mute, wallet: C.mute }

/** Tipos que não são uma pessoa comprando e vendendo. */
export const notPerson = (k?: KindRow) => !!k && ['pool', 'curve', 'stake', 'lock', 'program', 'vault', 'exchange'].includes(k.kind)

/** Selo do tipo. Carteira comum só aparece com `showWallet` (no resto, o normal não precisa de selo). */
export function KindTag({ k, showWallet }: { k?: KindRow; showWallet?: boolean }) {
  if (!k || k.kind === 'empty' || (k.kind === 'wallet' && !showWallet)) return null
  const name = t(NAMES[k.kind])
  return <Tag text={k.via && k.via !== 'LP' ? `${name} · ${k.via.toUpperCase()}` : name} color={COLORS[k.kind]} />
}

/** O nome que a pessoa deu a esta carteira, como marca-texto. */
export function MyLabel({ address }: { address: string }) {
  const { profile } = useProfile()
  const n = profile.notes?.[address]
  if (!n?.label) return null
  return <Text style={{ fontFamily: F.sansSemi, fontSize: 12.5, color: C.ink, backgroundColor: C.hl, paddingHorizontal: 3 }}>✎ {n.label}</Text>
}

/** Link "Apontar" que abre o editor de nome e nota da carteira. */
export function NoteLink({ address }: { address: string }) {
  const { profile } = useProfile()
  const [open, setOpen] = useState(false)
  const has = !!profile.notes?.[address]
  return (
    <>
      <Link label={has ? t('Editar apontamento') : t('Apontar')} onPress={() => setOpen((o) => !o)} />
      {open ? <NoteEditor address={address} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

export function NoteText({ address }: { address: string }) {
  const { profile } = useProfile()
  const n = profile.notes?.[address]?.note
  return n ? <Text style={{ fontFamily: F.sans, fontSize: 12.5, color: C.body, fontStyle: 'italic', marginTop: S.xs }}>“{n}”</Text> : null
}

export function NoteEditor({ address, onClose }: { address: string; onClose: () => void }) {
  const { profile, setNote } = useProfile()
  const cur = profile.notes?.[address]
  const [label, setLabel] = useState(cur?.label ?? '')
  const [note, setNoteText] = useState(cur?.note ?? '')
  const input = { borderWidth: 1.5, borderColor: C.ink, borderRadius: 8, paddingHorizontal: S.m, paddingVertical: S.s, fontFamily: F.sans, fontSize: 14, color: C.ink, backgroundColor: C.card } as const
  return (
    <View style={{ width: '100%', marginTop: S.s, padding: S.m, borderRadius: 16, backgroundColor: C.note, borderWidth: 1, borderColor: C.line, gap: S.s }}>
      <Text style={{ fontFamily: F.monoBold, fontSize: 10.5, color: C.ink, letterSpacing: 1 }}>{t('APONTAR ESTA CARTEIRA')}</Text>
      <TextInput value={label} onChangeText={(v) => setLabel(v.slice(0, 40))} maxLength={40} placeholder={t('Nome (ex.: baleia do lançamento)')} placeholderTextColor={C.mute} accessibilityLabel={t('Nome')} style={input} />
      <TextInput value={note} onChangeText={(v) => setNoteText(v.slice(0, 200))} maxLength={200} multiline placeholder={t('Nota (opcional)')} placeholderTextColor={C.mute} accessibilityLabel={t('Nota')} style={[input, { minHeight: 56, textAlignVertical: 'top' }]} />
      <Text style={{ fontFamily: F.sans, fontSize: 12, color: C.mute }}>{t('Só você vê. Fica no seu perfil e vai junto para a nuvem quando você entra com a carteira.')}</Text>
      <View style={{ flexDirection: 'row', gap: S.s }}>
        <Tap onPress={() => { setNote(address, { label, note }); onClose() }} accessibilityRole="button" style={{ backgroundColor: C.ink, borderRadius: 14, paddingHorizontal: S.l, paddingVertical: S.s }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.paper }}>{t('Salvar')}</Text>
        </Tap>
        {cur ? (
          <Tap onPress={() => { setNote(address, null); onClose() }} accessibilityRole="button" style={{ borderWidth: 1.5, borderColor: C.red, borderRadius: 14, paddingHorizontal: S.l, paddingVertical: S.s }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.red }}>{t('Apagar')}</Text>
          </Tap>
        ) : null}
        <Tap onPress={onClose} accessibilityRole="button" style={{ paddingHorizontal: S.m, paddingVertical: S.s }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.ink }}>{t('Cancelar')}</Text>
        </Tap>
      </View>
    </View>
  )
}
