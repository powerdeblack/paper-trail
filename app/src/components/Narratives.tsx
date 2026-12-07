/**
 * Narrativas agora: em que fase está cada tema do mercado da Solana (IA, cachorros, jogos…).
 * A dor: o degen descobre a narrativa quando ela já está no auge e compra de quem entrou cedo.
 * Mede as 25 maiores de cada categoria: dinheiro girando, quantas sobem, momento das últimas 6 h e tokens novos.
 */
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { usdShort } from '../lib/analysis'
import { loc, t } from '../lib/i18n'
import { C, F, S } from '../theme'
import { TokenIcon } from './TokenIcon'
import { CALC, Mono, SectionHead, Tag, Tap } from './ui'

const PROXY = process.env.EXPO_PUBLIC_PROXY_URL
type Phase = 'nascendo' | 'euforia' | 'virando' | 'esfriando' | 'fria' | 'estavel'
export type Narrative = { id: string; n: number; vol: number; breadth: number; med24: number; med6: number; fresh: number; phase: Phase; top: { symbol: string; img?: string; ch24: number }[] }

const PHASE = (): Record<Phase, { label: string; color: string; read: string }> => ({
  nascendo: { label: t('NASCENDO'), color: C.purple, read: t('Muito token novo entrando e o dinheiro ainda subindo. É cedo, e é onde mais nasce golpe: confira o criador antes.') },
  euforia: { label: t('EUFORIA'), color: C.red, read: t('Quase tudo subindo forte. Quem entra agora costuma comprar de quem entrou cedo.') },
  virando: { label: t('VIRANDO'), color: C.green, read: t('Caiu no dia, mas as últimas 6 h viraram para cima. Pode ser respiro, ainda não é tendência.') },
  esfriando: { label: t('ESFRIANDO'), color: '#B5651D', read: t('O dinheiro está saindo: poucas sobem ou as últimas horas viraram para baixo.') },
  fria: { label: t('FRIA'), color: C.mute, read: t('Caindo no dia e nas últimas horas. Ninguém está chegando.') },
  estavel: { label: t('SEM DIREÇÃO'), color: C.ink, read: t('Nem euforia nem fuga. O preço anda de lado.') },
})
const LABEL = (): Record<string, string> => ({
  gaming: t('Jogos'), ai: t('IA'), 'ai-agents': t('Agentes de IA'), meme: t('Memes'), animal: t('Animais'), dog: t('Cachorros'), cat: t('Gatos'), defi: 'DeFi',
  'perpetuals-platforms': t('Perpétuos'), 'tokenized-stocks': t('Ações tokenizadas'), 'pump-fun': 'pump.fun', nft: 'NFT', dao: 'DAO', bots: t('Robôs'),
})
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toLocaleString(loc(), { maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 })}%`

let memo: { at: number; d: { at: string; list: Narrative[] } } | null = null

export function Narratives({ onPick }: { onPick: (id: string) => void }) {
  const [d, setD] = useState(memo?.d ?? null)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => {
    if (!PROXY || (memo && Date.now() - memo.at < 5 * 60_000)) return
    let live = true
    fetch(`${PROXY}/narratives`)
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => {
        if (!x?.list) return
        memo = { at: Date.now(), d: x }
        if (live) setD(x)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  if (!d?.list?.length) return null
  const P = PHASE()
  const L = LABEL()
  return (
    <View style={{ marginBottom: S.l }}>
      <SectionHead title={t('NARRATIVAS AGORA')} right={`${CALC} ${t('FASE')}`} />
      {d.list.map((x) => {
        const p = P[x.phase] ?? P.estavel
        const isOpen = open === x.id
        return (
          <Tap key={x.id} onPress={() => setOpen(isOpen ? null : x.id)} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}
            style={{ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>{L[x.id] ?? x.id}</Text>
                  <Tag text={p.label} color={p.color} />
                </View>
                <Mono size={10}>{t('{v} girando · {b}% sobem · {f}% tokens novos', { v: usdShort(x.vol), b: Math.round(x.breadth * 100), f: Math.round(x.fresh * 100) })}</Mono>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: F.monoBold, fontSize: 12.5, color: x.med24 >= 0 ? C.green : C.red }}>{signed(x.med24)} <Mono size={9.5}>24H</Mono></Text>
                <Text style={{ fontFamily: F.monoBold, fontSize: 12, color: x.med6 >= 0 ? C.green : C.red }}>{signed(x.med6)} <Mono size={9.5}>6H</Mono></Text>
              </View>
            </View>
            {isOpen ? (
              <View style={{ marginTop: 6 }}>
                <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body }}>{p.read}</Text>
                <View style={{ flexDirection: 'row', gap: S.m, marginTop: 6, flexWrap: 'wrap' }}>
                  {x.top.map((k) => (
                    <View key={k.symbol} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <TokenIcon uri={k.img} label={k.symbol} size={18} />
                      <Mono size={10.5} color={C.ink} bold>{k.symbol}</Mono>
                      <Mono size={10.5} color={k.ch24 >= 0 ? C.green : C.red}>{signed(k.ch24)}</Mono>
                    </View>
                  ))}
                </View>
                <Tap onPress={() => onPick(x.id)} accessibilityRole="button" style={{ marginTop: 6 }}>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.red }}>{t('Ver os tokens desta narrativa')} ›</Text>
                </Tap>
              </View>
            ) : null}
          </Tap>
        )
      })}
      <Mono size={9.5} style={{ marginTop: S.xs }}>
        {t('AS 25 MAIORES DE CADA CATEGORIA NA SOLANA (COINGECKO). VARIAÇÃO PESADA PELO DINHEIRO QUE GIRA, SEM TOKENS COM MENOS DE 24 H. ATUALIZA A CADA HORA.')}
      </Mono>
    </View>
  )
}
