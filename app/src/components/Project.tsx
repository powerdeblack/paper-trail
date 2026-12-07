/**
 * O projeto por trás do token: site, whitepaper, redes e o que ele diz de si.
 * Duas fontes: a ficha da CoinGecko (revisada pela equipe dela) e o que o criador declarou na rede (sem revisão).
 * Cada link mostra o domínio antes do toque, porque imitações de site são o golpe mais comum.
 */
import { useState } from 'react'
import { Text, View } from 'react-native'
import { t } from '../lib/i18n'
import { openProject, projectHost } from '../lib/links'
import type { TokenReport } from '../lib/types'
import { C, F, S, TS } from '../theme'
import { Body, FATO, Mono, SectionHead, Tap } from './ui'

type L = { kind: string; url: string; host: string; src: 'cg' | 'chain' }

const handle = (h?: string | null) => (h && /^@?[A-Za-z0-9_]{1,32}$/.test(h) ? h.replace(/^@/, '') : null)
/** Descrição sem HTML e sem espaços sobrando. */
const plain = (s?: string | null) => (s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim()

export function linksOfReport(r: TokenReport): L[] {
  const out: L[] = []
  const seen = new Set<string>()
  const add = (kind: string, url: string | null | undefined, src: 'cg' | 'chain') => {
    if (!url) return
    const host = projectHost(url)
    const key = url.replace(/\/+$/, '').toLowerCase()
    if (!host || seen.has(key)) return
    seen.add(key)
    out.push({ kind, url, host, src })
  }
  const cg = r.coin?.links
  const i = r.info ?? ({} as NonNullable<TokenReport["info"]>)
  for (const u of cg?.home ?? []) add(t('Site'), u, 'cg')
  for (const u of i.websites ?? []) add(t('Site'), u, 'chain')
  add(t('Whitepaper'), cg?.whitepaper, 'cg')
  const x = handle(cg?.x) ?? handle(i.twitter_handle)
  if (x) add('X', `https://x.com/${x}`, cg?.x ? 'cg' : 'chain')
  const tg = handle(cg?.telegram) ?? handle(i.telegram_handle)
  if (tg) add('Telegram', `https://t.me/${tg}`, cg?.telegram ? 'cg' : 'chain')
  add('Discord', i.discord_url, 'chain')
  for (const u of cg?.chat ?? []) add(/discord/i.test(u) ? 'Discord' : t('Chat'), u, 'cg')
  for (const u of cg?.github ?? []) add('GitHub', u, 'cg')
  return out
}

export function Project({ r, n }: { r: TokenReport; n?: number }) {
  const [open, setOpen] = useState(false)
  const links = linksOfReport(r)
  const desc = plain(r.coin?.desc) || plain(r.info?.description)
  const descSrc = plain(r.coin?.desc) ? 'cg' : 'chain'
  const hasCg = links.some((l) => l.src === 'cg')
  const noWp = !r.coin?.links?.whitepaper
  return (
    <View style={{ marginBottom: S.l }}>
      <SectionHead title={`${n ? `${n}. ` : ''}${t('O PROJETO')}`} right={hasCg ? `${FATO} COINGECKO` : t('DECLARADO PELO CRIADOR')} />
      {!links.length && !desc ? (
        <Body size={TS.small} color={C.mute}>{t('Nenhum site, whitepaper ou rede social cadastrado. Comum em memecoins; num projeto que promete produto, é um sinal ruim.')}</Body>
      ) : null}
      {desc ? (
        <Tap onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <Text style={{ fontFamily: F.sans, fontSize: 13.5, lineHeight: 19, color: C.body }} numberOfLines={open ? undefined : 4}>{desc}</Text>
          <Mono size={10} style={{ marginTop: 2 }}>
            {(open ? t('MOSTRAR MENOS') : t('LER TUDO')) + ' · ' + (descSrc === 'cg' ? t('TEXTO DA FICHA NA COINGECKO, EM INGLÊS') : t('TEXTO DO PRÓPRIO CRIADOR, SEM REVISÃO'))}
          </Mono>
        </Tap>
      ) : null}
      {links.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: S.s }}>
          {links.map((l) => (
            <Tap key={l.url} onPress={() => openProject(l.url)} accessibilityRole="link" accessibilityLabel={`${l.kind} ${l.host}`}
              style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: l.src === 'cg' ? C.ink : C.line, borderStyle: l.src === 'cg' ? 'solid' : 'dashed', backgroundColor: C.card }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: C.ink }}>{l.kind} ↗</Text>
              <Mono size={10}>{l.host}</Mono>
            </Tap>
          ))}
        </View>
      ) : null}
      {links.length ? (
        <Mono size={9.5} style={{ marginTop: S.xs }}>
          {t('BORDA CHEIA: FICHA DA COINGECKO · TRACEJADA: DECLARADO PELO CRIADOR NA REDE, SEM REVISÃO. CONFIRA O DOMÍNIO ANTES DE CONECTAR A CARTEIRA.')}
          {links.length && noWp && hasCg ? ' · ' + t('SEM WHITEPAPER NA FICHA.') : ''}
        </Mono>
      ) : null}
    </View>
  )
}
