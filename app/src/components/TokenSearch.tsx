import { useEffect, useState } from 'react'
import { ActivityIndicator, Image, Text, TextInput, View } from 'react-native'
import { Chevron, Tap as Pressable, TapCard } from './ui'
import { short, usd, usdShort } from '../lib/analysis'
import { searchTokens, type Origin, type SearchHit } from '../lib/data'
import { C, F, S, TS } from '../theme'
import { Body, Card, Mono } from './ui'
import { t } from '../lib/i18n'

export const isAddress = (v: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)

/** Busca por nome (tokens listados na CoinGecko, na Solana) ou endereço de contrato (tokens novos). */
export function TokenSearch({ onPick, autoFocus, children }: { onPick: (address: string) => void; autoFocus?: boolean; children?: React.ReactNode }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const [origin, setOrigin] = useState<Origin | undefined>()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const text = q.trim()
  const addr = isAddress(text)

  useEffect(() => {
    setErr('')
    if (addr || text.length < 2) {
      setHits(null)
      setOrigin(undefined)
      setBusy(false)
      return
    }
    let live = true
    setBusy(true)
    const timer = setTimeout(() => {
      searchTokens(text)
        .then((r) => {
          if (!live) return
          setHits(r.hits)
          setOrigin(r.origin)
        })
        .catch(() => live && setErr(t('A busca falhou. Confira a internet e tente de novo.')))
        .finally(() => live && setBusy(false))
    }, 350)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [text, addr])

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: C.ink, borderRadius: 8, backgroundColor: C.card, paddingHorizontal: S.m }}>
        <Text style={{ fontSize: 17, color: C.ink, marginRight: S.s }}>⌕</Text>
        <TextInput
          value={q}
          onChangeText={setQ}
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => (addr ? onPick(text) : hits?.[0] && onPick(hits[0].address))}
          placeholder={t("Nome, símbolo ou endereço")}
          placeholderTextColor={C.mute}
          accessibilityLabel={t("Buscar token")}
          style={{ flex: 1, paddingVertical: S.m, fontFamily: F.sans, fontSize: 15, color: C.ink }}
        />
        {q ? (
          <Pressable onPress={() => setQ('')} accessibilityLabel={t("Limpar")} hitSlop={10}>
            <Text style={{ fontSize: 18, color: C.mute }}>×</Text>
          </Pressable>
        ) : null}
      </View>

      {addr ? (
        <TapCard onPress={() => onPick(text)} style={{ marginTop: S.m, flexDirection: 'row', alignItems: 'center', gap: S.s }}>
            <View style={{ flex: 1 }}>
              <Mono size={TS.label}>{t("ENDEREÇO DE CONTRATO")}</Mono>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink, marginTop: 2 }}>{t('Abrir {a}', { a: short(text) })}</Text>
            </View>
            <Chevron />
        </TapCard>
      ) : null}

      {busy ? <ActivityIndicator style={{ marginTop: S.l }} color={C.ink} /> : null}
      {err ? <Body color={C.red} style={{ marginTop: S.m }}>{err}</Body> : null}

      {origin && !busy ? <OriginCard o={origin} /> : null}

      {hits && !busy ? (
        <View style={{ marginTop: S.m }}>
          {hits.length === 0 ? (
            <Body style={{ marginTop: S.s }}>{t("Nenhum token listado na Solana com esse nome. Se for um token novo (como os da pump.fun), cole o endereço do contrato.")}</Body>
          ) : (
            <>
              <Mono size={TS.label} color={C.ink} style={{ marginBottom: S.xs }}>◎ {t("NA SOLANA · LISTADOS NA COINGECKO")}</Mono>
              {hits.map((h) => (
                <Pressable key={h.id} onPress={() => onPick(h.address)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, paddingVertical: S.m, borderBottomWidth: 1, borderBottomColor: C.line }}>
                  {h.thumb?.startsWith('https://') ? <Image source={{ uri: h.thumb }} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.line }} /> : <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.line }} />}
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }}>{h.name}</Text>
                    <Mono size={TS.label}>{h.symbol} · {short(h.address)}</Mono>
                    {h.via ? <Mono size={TS.label} color={C.red}>{t('{c} NA SOLANA', { c: h.via.toUpperCase() })}</Mono> : null}
                  </View>
                  {h.rank ? <Mono size={TS.label} color={C.ink}>#{h.rank}</Mono> : null}
                  <Chevron />
                </Pressable>
              ))}
              <Body size={TS.small} color={C.mute} style={{ marginTop: S.s }}>{t("Não achou? Tokens novos não aparecem na busca: cole o endereço do contrato.")}</Body>
            </>
          )}
        </View>
      ) : null}
      {!hits && !addr && !busy ? children : null}
    </View>
  )
}

/** Moeda de outra rede (BTC, ETH, XRP…): dado da CoinGecko e o que existe dela na Solana. */
function OriginCard({ o }: { o: Origin }) {
  const up = (o.change24 ?? 0) >= 0
  return (
    <Card style={{ marginTop: S.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
        {o.thumb?.startsWith('https://') ? <Image source={{ uri: o.thumb }} style={{ width: 24, height: 24, borderRadius: 12 }} /> : null}
        <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink, flex: 1 }}>
          {o.name} <Text style={{ color: C.mute }}>{o.symbol}</Text>
        </Text>
        {o.rank ? <Mono size={TS.label} color={C.ink}>#{o.rank}</Mono> : null}
      </View>
      {o.price != null ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s, marginTop: S.xs }}>
          <Text style={{ fontFamily: F.serif, fontSize: 30, color: C.ink, letterSpacing: -0.5 }}>{usd(o.price, o.price < 10 ? 4 : 0)}</Text>
          {o.change24 != null ? <Mono size={12} bold color={up ? C.green : C.red}>{up ? '▲' : '▼'} {Math.abs(o.change24).toFixed(1)}% 24h</Mono> : null}
        </View>
      ) : null}
      {o.mcap ? <Mono size={TS.label}>{t('valor de mercado')} {usdShort(o.mcap)}</Mono> : null}
      <Mono size={9.5} style={{ marginTop: 4 }}>
        <Text style={{ color: C.green }}>✓</Text> {t('DADO DA COINGECKO')}
      </Mono>
      <Body size={TS.small} style={{ marginTop: S.s }}>
        {o.bridged
          ? t('O {n} vive na rede dele. Na Solana, ele circula nas versões abaixo: é nelas que dá para ver liquidez, carteiras e o rastro.', { n: o.name })
          : t('O {n} não circula na Solana. Abaixo, tokens da Solana com nome parecido: confira o endereço antes de confiar.', { n: o.name })}
      </Body>
    </Card>
  )
}
