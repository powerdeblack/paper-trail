/**
 * Categorias do Mercado: jogos, IA, memes, DeFi… Só tokens da Solana, das categorias onchain da CoinGecko
 * (o servidor do Paper Trail filtra a rede e guarda 15 min). Toque num token para abrir o retrato dele.
 */
import { Loading } from './Loading'
import { useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { price, usdShort } from '../lib/analysis'
import { useSparks } from '../lib/data'
import { loc, t } from '../lib/i18n'
import { C, F, S, TS } from '../theme'
import { Narratives } from './Narratives'
import { Anchor, useJump } from './Sections'
import { TokenIcon } from './TokenIcon'
import { SparkBg } from './SparkBg'
import { dexName } from './TokenPeriod'
import { FATO, Mono, SectionHead, Tag, Tap, Fine } from './ui'

const PROXY = process.env.EXPO_PUBLIC_PROXY_URL

type CatToken = { token: string; symbol: string; name: string; img?: string; pool: string; dex: string; price: number; ch24: number; vol24: number; liq: number; cap: number; tx24: number; createdAt: string }
type Sort = 'vol' | 'liq' | 'up'

const CATS = () =>
  [
    ['gaming', t('Jogos')],
    ['ai', t('IA')],
    ['ai-agents', t('Agentes de IA')],
    ['meme', t('Memes')],
    ['animal', t('Animais')],
    ['dog', t('Cachorros')],
    ['cat', t('Gatos')],
    ['defi', 'DeFi'],
    ['perpetuals-platforms', t('Perpétuos')],
    ['tokenized-stocks', t('Ações tokenizadas')],
    ['pump-fun', 'pump.fun'],
    ['nft', 'NFT'],
    ['dao', 'DAO'],
    ['bots', t('Robôs')],
  ] as const

const cache = new Map<string, CatToken[]>()

export function Categories({ onPick, middle }: { onPick: (address: string) => void; middle?: React.ReactNode }) {
  const [cat, setCat] = useState<string | null>(null)
  const [list, setList] = useState<CatToken[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [sort, setSort] = useState<Sort>('vol')
  const [retry, setRetry] = useState(0)
  const jump = useJump()

  useEffect(() => {
    if (!cat) return
    let live = true
    setErr(null)
    const hit = cache.get(cat)
    if (hit) {
      setList(hit)
      return
    }
    setList(null)
    if (!PROXY) {
      setErr(t('As categorias precisam do servidor do Paper Trail.'))
      return
    }
    // Internet fraca ou limite momentâneo: tenta mais duas vezes, com uma pausa, antes de mostrar o erro.
    const once = () => fetch(`${PROXY}/cat?id=${cat}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
    once()
      .catch(() => wait(1500).then(() => live && once()))
      .catch(() => wait(3000).then(() => live && once()))
      .then((d: { tokens: CatToken[] } | false) => {
        if (!d) return
        cache.set(cat, d.tokens ?? [])
        if (live) setList(d.tokens ?? [])
      })
      .catch(() => live && setErr(t('A CoinGecko não respondeu agora. Tente de novo em instantes.')))
    return () => {
      live = false
    }
  }, [cat, retry])

  // Mesmo símbolo em mais de um token da lista: pode ser imitação. Vale conferir o endereço.
  const symCount = new Map<string, number>()
  for (const x of list ?? []) symCount.set(x.symbol.toUpperCase(), (symCount.get(x.symbol.toUpperCase()) ?? 0) + 1)
  const rows = [...(list ?? [])].sort((a, b) => (sort === 'liq' ? b.liq - a.liq : sort === 'up' ? b.ch24 - a.ch24 : b.vol24 - a.vol24))
  const sparks = useSparks(rows.map((x) => x.token))

  return (
    <View style={{ marginBottom: S.l }}>
      <Narratives
        onPick={(id) => {
          setCat(id)
          jump('cats')
        }}
      />
      {middle}
      <Anchor id="cats" label={t('Categorias')} sub={t('Tokens da Solana por setor: memes, IA, jogos…')} />
      <SectionHead title={t('CATEGORIAS NA SOLANA')} right="COINGECKO" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
        {CATS().map(([id, label]) => (
          <Tap key={id} onPress={() => setCat(cat === id ? null : id)} accessibilityRole="button" accessibilityState={{ selected: cat === id }}
            style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 22, borderWidth: 1, borderColor: cat === id ? C.ink : C.line, backgroundColor: cat === id ? C.ink : C.card }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: cat === id ? C.paper : C.ink }}>{label}</Text>
          </Tap>
        ))}
      </ScrollView>

      {cat ? (
        <View style={{ marginTop: S.s, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14, }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 4 }}>
            <Mono size={10.5}>{t('ORDEM')}</Mono>
            {([['vol', t('Mais negociados')], ['liq', t('Mais liquidez')], ['up', t('Maior alta 24 h')]] as const).map(([k, label]) => (
              <Tap key={k} onPress={() => setSort(k)} accessibilityRole="button" accessibilityState={{ selected: sort === k }}
                style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, borderWidth: 1, borderColor: sort === k ? C.ink : C.line, backgroundColor: sort === k ? C.ink : 'transparent' }}>
                <Mono size={10.5} bold color={sort === k ? C.paper : C.ink}>{label}</Mono>
              </Tap>
            ))}
          </View>
          {err ? (
            <Tap onPress={() => setRetry((n) => n + 1)} accessibilityRole="button">
              <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.red, marginTop: S.s }}>
                {err} <Text style={{ fontFamily: F.sansSemi, textDecorationLine: 'underline' }}>{t('Tentar de novo')} ›</Text>
              </Text>
            </Tap>
          ) : null}
          {!err && !list ? (
            <View style={{ paddingVertical: S.l, alignItems: 'center' }}>
              <Loading size={44} />
            </View>
          ) : null}
          {list && !list.length ? <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.mute, marginTop: S.s }}>{t('Nenhum token da Solana nesta categoria agora.')}</Text> : null}
          {rows.map((x, i) => {
            const ageH = x.createdAt ? (Date.now() - Date.parse(x.createdAt)) / 3600_000 : -1
            const dup = (symCount.get(x.symbol.toUpperCase()) ?? 0) > 1
            const up = x.ch24 >= 0
            return (
              <Tap key={x.token} onPress={() => onPick(x.token)} accessibilityRole="button" accessibilityLabel={x.symbol}
                style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
                <SparkBg data={sparks[x.token]} up={up} />
                <Text style={{ width: 22, fontFamily: F.serif, fontSize: 15, color: C.mute, textAlign: 'center' }}>{i + 1}</Text>
                <TokenIcon uri={x.img} label={x.symbol} size={28} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={{ fontFamily: F.sansSemi, fontSize: 15, color: C.ink }} numberOfLines={1}>{x.symbol}</Text>
                    {ageH >= 0 && ageH < 72 ? <Tag text={t('NOVA · {n} H', { n: Math.max(1, Math.round(ageH)) })} color={C.purple} /> : null}
                    {dup ? <Tag text={t('NOME REPETIDO')} color={C.red} /> : null}
                  </View>
                  <Mono size={10}>{t('giro 24 h {v} · liquidez {l}', { v: usdShort(x.vol24), l: usdShort(x.liq) })}</Mono>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: F.monoBold, fontSize: 12.5, color: C.ink }}>{price(x.price)}</Text>
                  <Text style={{ fontFamily: F.monoBold, fontSize: 12, color: up ? C.green : C.red }}>{up ? '▲' : '▼'} {Math.abs(x.ch24).toLocaleString(loc(), { maximumFractionDigits: Math.abs(x.ch24) < 10 ? 1 : 0 })}%</Text>
                </View>
              </Tap>
            )
          })}
          {list?.length ? (
            <Fine>
              {Array.from(symCount.values()).some((v) => v > 1) ? t('NOME REPETIDO: MAIS DE UM TOKEN COM O MESMO SÍMBOLO. IMITAÇÕES SÃO COMUNS: CONFIRA O ENDEREÇO NO RETRATO.') + ' · ' : ''}
              {t('CATEGORIAS ONCHAIN DA COINGECKO, SÓ A REDE SOLANA, UMA LINHA POR TOKEN (A MAIOR POOL)')}
            </Fine>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}
