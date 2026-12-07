/**
 * Notícias do período escolhido, da CoinGecko. Separa o que é sobre o token do que só o cita
 * (resumos de mercado com muitas moedas) e marca publieditorial: notícia paga não é notícia.
 */
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { loadNews, type News as N } from '../lib/data'
import { pct, reactionAfter } from '../lib/analysis'
import { loc, t } from '../lib/i18n'
import { openProject, projectHost } from '../lib/links'
import type { TokenReport } from '../lib/types'
import { C, F, S } from '../theme'
import { CALC, FATO, Mono, SectionHead, Tag, Tap } from './ui'

export function News({ r, days }: { r: TokenReport; days: number }) {
  const id = r.coin?.id
  const [all, setAll] = useState<N[] | null>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    let live = true
    setAll(null)
    if (id) loadNews(id).then((x) => live && setAll(x))
    return () => {
      live = false
    }
  }, [id])
  if (!id) return null
  const since = Date.now() - days * 86400_000
  const list = (all ?? []).filter((x) => x.at >= since)
  const about = list.filter((x) => x.related <= 3 && !x.ad)
  const rest = list.filter((x) => !(x.related <= 3 && !x.ad))
  const shown = more ? [...about, ...rest] : about.slice(0, 5)
  const oldest = all?.length ? all[all.length - 1].at : null
  return (
    <View style={{ marginTop: S.l }}>
      <SectionHead title={t('NOTÍCIAS EM {d} DIAS', { d: days })} right={`${FATO} COINGECKO`} />
      {all && !list.length ? (
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.mute }}>
          {all.length ? t('Nenhuma notícia neste período. A mais recente é de {d}.', { d: new Date(all[0].at).toLocaleDateString(loc()) }) : t('A CoinGecko não tem notícias sobre este token.')}
        </Text>
      ) : null}
      {shown.map((x) => {
        const sideNote = x.ad ? t('PUBLIEDITORIAL') : x.related > 3 ? t('SÓ CITA') : null
        const d = reactionAfter(x.at, r.hourly, r.candles)
        return (
          <Tap key={x.url} onPress={() => openProject(x.url)} accessibilityRole="link" accessibilityLabel={x.title}
            style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <Mono size={10} color={C.ink} bold>{new Date(x.at).toLocaleDateString(loc(), { day: '2-digit', month: 'short' }).toUpperCase()}</Mono>
              <Mono size={10}>{x.source} · {projectHost(x.url)}</Mono>
              {sideNote ? <Tag text={sideNote} color={x.ad ? C.red : C.mute} /> : null}
            </View>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 14, color: x.ad || x.related > 3 ? C.body : C.ink, marginTop: 2 }}>{x.title} ↗</Text>
            {d != null ? (
              <Mono size={10} color={Math.abs(d) < 0.05 ? C.mute : d > 0 ? C.green : C.red} bold style={{ marginTop: 2 }}>
                {CALC} {t('PREÇO NAS 24 H SEGUINTES')}: {d >= 0 ? '▲' : '▼'} {pct(Math.abs(d), Math.abs(d) < 0.1 ? 1 : 0)}{Math.abs(d) < 0.05 ? ' · ' + t('NÃO MEXEU') : ''}
              </Mono>
            ) : null}
          </Tap>
        )
      })}
      {list.length > shown.length || more ? (
        <Tap onPress={() => setMore(!more)} accessibilityRole="button" style={{ paddingVertical: 8 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.red }}>{more ? t('Mostrar só as principais') : t('Ver todas ({n}), com resumos de mercado e publieditoriais', { n: list.length })}</Text>
        </Tap>
      ) : null}
      {list.length ? (
        <Mono size={9.5} style={{ marginTop: S.xs }}>
          {t('NOTÍCIAS DE SITES DO SETOR, REUNIDAS PELA COINGECKO. EM INGLÊS. NOTÍCIA NÃO É PROVA: CONFIRA NO GRÁFICO SE O PREÇO REAGIU.')}
          {oldest && oldest > since ? ' ' + t('A LISTA COMEÇA EM {d}.', { d: new Date(oldest).toLocaleDateString(loc()) }) : ''}
        </Mono>
      ) : null}
    </View>
  )
}
