/**
 * Vigia do criador: para cada token salvo, olha a carteira de quem criou e mostra o que ela fez
 * desde a última vez que a pessoa conferiu. A comunidade costuma descobrir tarde que o criador vendeu.
 * Roda quando o app abre (sem serviço em segundo plano), no máximo 10 tokens.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { usdShort } from '../lib/analysis'
import { creatorMoves, isLive } from '../lib/data'
import { t, tp } from '../lib/i18n'
import { useProfile } from '../lib/profile'
import { C, F, S, TS } from '../theme'
import { Body, Chevron, FATO, Mono, SectionHead, Tap } from './ui'

const KEY = 'papertrail.creatorSeen.v1'
type Row = { token: string; symbol: string; buy: number; sell: number; n: number; last: string; noDev?: boolean }

const ago = (ts: string) => {
  const h = (Date.now() - Date.parse(ts)) / 3600_000
  return h < 1 ? t('há menos de 1 h') : h < 48 ? t('há {n} h', { n: Math.round(h) }) : t('há {n} dias', { n: Math.round(h / 24) })
}

export function CreatorWatch() {
  const router = useRouter()
  const { profile } = useProfile()
  const stars = (profile.stars ?? []).slice(0, 10)
  const keyList = stars.map((s) => s.address).join(',')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [seen, setSeen] = useState<Record<string, number>>({})

  useEffect(() => {
    if (!isLive || !stars.length) return
    let live = true
    ;(async () => {
      const saved: Record<string, number> = JSON.parse((await AsyncStorage.getItem(KEY).catch(() => null)) ?? '{}') || {}
      // Primeira vez que um token entra na vigia: começa a contar dos últimos 7 dias.
      for (const s of stars) if (!saved[s.address]) saved[s.address] = Date.now() - 7 * 86400_000
      if (live) setSeen(saved)
      const out = await Promise.all(
        stars.map(async (s) => {
          const c = await creatorMoves(s.address).catch(() => null)
          if (!c) return { token: s.address, symbol: s.symbol, buy: 0, sell: 0, n: 0, last: '', noDev: true }
          const fresh = c.moves.filter((m) => Date.parse(m.ts) > saved[s.address])
          return {
            token: s.address,
            symbol: s.symbol,
            buy: fresh.filter((m) => m.kind === 'buy').reduce((a, m) => a + m.usd, 0),
            sell: fresh.filter((m) => m.kind === 'sell').reduce((a, m) => a + m.usd, 0),
            n: fresh.length,
            last: fresh.length ? fresh[fresh.length - 1].ts : '',
          }
        }),
      )
      if (live) setRows(out)
    })()
    return () => {
      live = false
    }
  }, [keyList])

  if (!stars.length || !isLive) return null
  const moved = (rows ?? []).filter((r) => r.n > 0).sort((a, b) => b.sell - a.sell)
  const quiet = (rows ?? []).filter((r) => !r.n && !r.noDev).length
  const markSeen = async (token: string) => {
    const next = { ...seen, [token]: Date.now() }
    setSeen(next)
    setRows((rs) => (rs ?? []).map((r) => (r.token === token ? { ...r, n: 0, buy: 0, sell: 0 } : r)))
    await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {})
  }

  return (
    <View style={{ marginTop: S.l }}>
      <SectionHead title={t('VIGIA DO CRIADOR')} right={`${FATO} COINGECKO`} />
      {!rows ? <Mono size={TS.label}>{t('CONFERINDO AS CARTEIRAS DOS CRIADORES DOS SEUS TOKENS SALVOS…')}</Mono> : null}
      {moved.map((r) => (
        <View key={r.token} style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: S.s, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
          <Tap onPress={() => router.push({ pathname: '/pistas', params: { token: r.token } })} accessibilityRole="button" accessibilityLabel={r.symbol} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.s }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.sell ? C.red : C.green }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 14.5, color: C.ink }}>
                {r.sell ? t('Criador de {s} vendeu {v}', { s: r.symbol, v: usdShort(r.sell) }) : t('Criador de {s} comprou {v}', { s: r.symbol, v: usdShort(r.buy) })}
              </Text>
              <Mono size={10}>{tp(r.n, '{n} NEGÓCIO', '{n} NEGÓCIOS')} · {r.buy && r.sell ? t('COMPROU {v}', { v: usdShort(r.buy) }) + ' · ' : ''}{t('ÚLTIMO')} {ago(r.last).toUpperCase()}</Mono>
            </View>
            <Chevron />
          </Tap>
          <Tap onPress={() => markSeen(r.token)} accessibilityRole="button" accessibilityLabel={t('Marcar como visto')} hitSlop={8} style={{ paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: C.line, borderRadius: 5 }}>
            <Mono size={10} color={C.ink}>{t('VISTO')}</Mono>
          </Tap>
        </View>
      ))}
      {rows && !moved.length ? (
        <Body size={TS.small} color={C.mute}>{quiet ? t('Nenhum criador dos seus {n} tokens salvos comprou ou vendeu desde a última olhada.', { n: quiet }) : t('A CoinGecko não identifica o criador dos seus tokens salvos (comum em tokens antigos ou fora da pump.fun).')}</Body>
      ) : null}
      <Mono size={9.5} style={{ marginTop: S.xs }}>{t('SÓ TOKENS SALVOS (★), ATÉ 10. CONFERE AO ABRIR O APP; AVISO NO CELULAR VEM NUMA PRÓXIMA VERSÃO.')}</Mono>
    </View>
  )
}
