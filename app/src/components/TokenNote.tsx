/** Anotação privada num token: fica no perfil (e na nuvem, se a pessoa entrou) e aparece no Caderno. */
import { useEffect, useState } from 'react'
import { TextInput, View } from 'react-native'
import { t } from '../lib/i18n'
import { useProfile } from '../lib/profile'
import { C, F, S } from '../theme'
import { Mono, SectionHead, Tap } from './ui'

export function TokenNote({ address, symbol, name }: { address: string; symbol: string; name: string }) {
  const { profile, setTokenNote } = useProfile()
  const saved = (profile.stars ?? []).find((x) => x.address === address)?.note ?? ''
  const [text, setText] = useState(saved)
  useEffect(() => setText(saved), [address, saved])
  const dirty = text.trim() !== saved
  const save = () => dirty && setTokenNote({ address, symbol, name }, text)
  return (
    <View style={{ marginBottom: S.l }}>
      <SectionHead title={t('MINHAS ANOTAÇÕES')} right={t('SÓ VOCÊ VÊ')} />
      <TextInput value={text} onChangeText={setText} onBlur={save} multiline maxLength={500} placeholder={t('Por que entrou, preço de saída, o que conferir amanhã…')} placeholderTextColor={C.mute}
        accessibilityLabel={t('Minhas anotações')}
        style={{ minHeight: 76, padding: S.s, borderWidth: 1, borderLeftWidth: 4, borderColor: C.line, borderLeftColor: C.gold, borderRadius: 14, backgroundColor: C.card, fontFamily: F.sans, fontSize: 14, color: C.ink, textAlignVertical: 'top' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: S.s }}>
        <Mono size={10} style={{ flex: 1 }}>{t('{n}/500 · ANOTAR SALVA O TOKEN NO CADERNO (PERFIL)', { n: text.length })}</Mono>
        {dirty ? (
          <Tap onPress={save} accessibilityRole="button" style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9, backgroundColor: C.ink }}>
            <Mono size={10.5} bold color={C.paper}>{t('SALVAR')}</Mono>
          </Tap>
        ) : saved ? <Mono size={10} color={C.green} bold>{t('✓ SALVO')}</Mono> : null}
      </View>
    </View>
  )
}
