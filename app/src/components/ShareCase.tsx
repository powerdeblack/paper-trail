import type React from 'react'
/**
 * Compartilhar o caso: uma imagem do quadro do caso (feita no aparelho) e o texto do post.
 * No Android vai direto para o app do X com imagem e texto; sem o X, abre o compartilhamento do sistema.
 * Na web não há imagem: só o texto no X.
 */
import { Lockup } from './Logo'
import { useRef, useState } from 'react'
import { ActivityIndicator, Modal, Platform, ScrollView, Text, View } from 'react-native'
import { shareOnX } from '../lib/links'
import { tick } from '../lib/analysis'
import { noteShare } from '../lib/stats'
import { loc, t } from '../lib/i18n'
import { C, F, S } from '../theme'
import { Mono, Stamp, Tap } from './ui'

export type CaseEv = { pts: number; color: string; title: string; fact: string }
export type CaseCard = {
  symbol: string
  name: string
  token: string
  level: { text: string; color: string }
  score: number
  ev: CaseEv[]
  stats: { k: string; v: string; color?: string }[]
  post: string
}

export function ShareCase({ card, custom, visible, onClose }: { card?: CaseCard; custom?: { node: React.ReactNode; post: string }; visible: boolean; onClose: () => void }) {
  const post = custom?.post ?? card?.post ?? ''
  const ref = useRef<any>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const native = Platform.OS !== 'web'

  const send = async (toX: boolean) => {
    if (!ref.current) return
    setBusy(true)
    setErr('')
    try {
      const { captureRef } = require('react-native-view-shot')
      const Share = require('react-native-share').default
      const uri: string = await captureRef(ref, { format: 'png', quality: 1, width: 1080, result: 'tmpfile' })
      const url = uri.startsWith('file://') ? uri : `file://${uri}`
      const opts = { url, type: 'image/png', message: post, failOnCancel: false }
      if (toX) {
        try {
          await Share.shareSingle({ ...opts, social: Share.Social.TWITTER })
        } catch {
          await Share.open(opts) // sem o app do X: escolhe onde postar
        }
      } else await Share.open(opts)
      onClose()
    } catch (e) {
      if (!/cancel|did not share/i.test(String((e as Error)?.message))) setErr(t('Não consegui montar a imagem. Tente só o texto.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ScrollView style={{ flex: 1, backgroundColor: C.ink }} contentContainerStyle={{ padding: S.l, paddingTop: S.xl }}>
        <Mono size={11} color={C.paper} bold style={{ letterSpacing: 1.2, marginBottom: S.s }}>{t('PRÉVIA DA IMAGEM')}</Mono>
        <View ref={ref} collapsable={false}>
          {custom ? custom.node : card ? <Card c={card} /> : null}
        </View>
        {err ? <Text style={{ fontFamily: F.sans, fontSize: 13, color: '#F3B0A9', marginTop: S.s }}>{err}</Text> : null}
        <View style={{ gap: S.s, marginTop: S.l }}>
          {native ? (
            <>
              <Tap onPress={() => send(true)} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: S.s, paddingVertical: 14, borderRadius: 14, backgroundColor: C.paper }}>
                {busy ? <ActivityIndicator color={C.ink} /> : <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>𝕏  {t('Postar no X com a imagem')}</Text>}
              </Tap>
              <Tap onPress={() => send(false)} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: C.paper }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.paper }}>{t('Outros apps')}</Text>
              </Tap>
            </>
          ) : null}
          <Tap onPress={() => {
            noteShare()
            shareOnX(post)
          }} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 10 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: C.paper, textDecorationLine: 'underline' }}>{t('Só o texto no X')}</Text>
          </Tap>
          <Tap onPress={onClose} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: C.mute }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: C.paper }}>{t('Fechar')}</Text>
          </Tap>
        </View>
      </ScrollView>
    </Modal>
  )
}

/** A imagem: o quadro do caso em formato de ficha, para caber bem na linha do tempo (4:5). */
function Card({ c: c0 }: { c: CaseCard }) {
  const c = { ...c0, ev: c0.ev.filter((e) => e.pts > 0) }
  const [w, setW] = useState(0)
  const tight = c.ev.length >= 5
  const today = new Date().toLocaleDateString(loc(), { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ backgroundColor: C.paper, padding: 18, minHeight: w ? w * 1.25 : undefined, borderRadius: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Lockup size={22} />
        <Mono size={8.5} color={C.ink} bold style={{ letterSpacing: 1 }}>{t('QUADRO DO CASO')} · {today.toUpperCase()}</Mono>
      </View>
      <View style={{ height: 2, backgroundColor: C.ink, marginTop: 6 }} />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.serif, fontSize: 30, color: C.ink, letterSpacing: -1 }} numberOfLines={1} adjustsFontSizeToFit>{tick(c.symbol)}</Text>
          <Mono size={8.5}>{c.name ? c.name + ' · ' : ''}{c.token.slice(0, 6)}…{c.token.slice(-6)}</Mono>
        </View>
        <Stamp text={c.level.text} color={c.level.color} rotate={-5} />
      </View>

      {c.stats.length ? (
        <View style={{ flexDirection: 'row', marginTop: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
          {c.stats.slice(0, 3).map((s, i) => (
            <View key={s.k} style={{ flex: 1, paddingVertical: 6, paddingLeft: i ? 8 : 0, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}>
              <Mono size={7.5}>{s.k}</Mono>
              <Text style={{ fontFamily: F.serif, fontSize: 17, color: s.color ?? C.ink }} numberOfLines={1} adjustsFontSizeToFit>{s.v}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={{ fontFamily: F.serif, fontSize: 15, color: C.ink, marginTop: 10 }}>
        {c.ev.length ? (c.ev.length === 1 ? t('1 evidência') : t('{n} evidências', { n: c.ev.length })) : t('Nada fora do comum')}
        <Text style={{ fontFamily: F.mono, fontSize: 9, color: C.mute }}>  ≈ {t('{s} pontos', { s: c.score })}</Text>
      </Text>
      <View style={{ flex: 1 }}>
        {c.ev.slice(0, 5).map((e, i) => (
          <View key={e.title} style={{ flexDirection: 'row', gap: 8, paddingTop: 6, marginTop: 5, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed' }}>
            <Text style={{ width: 16, fontFamily: F.serif, fontSize: 14, color: e.color }}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 11.5, color: C.ink }} numberOfLines={1}>{e.title}</Text>
              <Text style={{ fontFamily: F.sans, fontSize: 10, color: C.body }} numberOfLines={tight ? 1 : 2}>{e.fact}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={{ height: 1, backgroundColor: C.ink, marginTop: 6 }} />
      <Mono size={7.5} style={{ marginTop: 4 }}>✓ {t('DADOS: COINGECKO API')} · ≈ {t('LEITURA: PAPER TRAIL')} · {t('SINAL, NÃO ACUSAÇÃO')}</Mono>
    </View>
  )
}
