/**
 * Anatomia do token: a tokenomics que a CoinGecko informa, em quatro perguntas.
 * Quem manda no token, como ele está dividido, quanto ainda pode chegar ao mercado e a nota de confiança.
 * Tudo é dado da CoinGecko; o Paper Trail só faz as contas de proporção (marcadas com ≈).
 * O que a CoinGecko não informa (calendário de desbloqueio, fatias de time e investidores) aparece como não informado.
 */
import { Text, View } from 'react-native'
import { amountShort, pct, usdShort } from '../lib/analysis'
import { getLang, loc, t } from '../lib/i18n'
import type { TokenReport } from '../lib/types'
import { C, F, S, TS } from '../theme'
import { Explain } from './Explain'
import { Body, CALC, FATO, Mono, SectionHead } from './ui'

const ORANGE = '#B5651D'
const num = (x: any) => {
  const v = parseFloat(x)
  return Number.isFinite(v) ? v : null
}
const amount = (v: number) =>
  v >= 1e12
    ? (v / 1e12).toLocaleString(loc(), { maximumFractionDigits: 1 }) + (getLang() === 'en' ? 'T' : getLang() === 'pt' ? ' tri' : ' billones')
    : v >= 1e9
      ? (v / 1e9).toLocaleString(loc(), { maximumFractionDigits: v >= 1e11 ? 0 : 2 }) + (getLang() === 'en' ? 'B' : getLang() === 'pt' ? ' bi' : ' mil M')
      : amountShort(v)

/**
 * Tipo do token pelas categorias da CoinGecko. Stablecoins, tokens de staking e tokens embrulhados
 * têm emissor ou protocolo que cria e queima tokens conforme depósitos: isso é o funcionamento, não golpe.
 * Mas o congelamento da stablecoin é real: o emissor pode bloquear uma carteira.
 */
export type TokenKind = 'stable' | 'staked' | 'wrapped' | null
export function kindOf(r: TokenReport): TokenKind {
  const c = (r.coin?.categories ?? []).map((x) => x.toLowerCase())
  if (c.some((x) => x === 'stablecoins' || x.includes('stablecoin'))) return 'stable'
  // "Liquid Staking Governance Tokens" (JTO e afins) é token de governança, não token de staking.
  if (c.some((x) => x === 'liquid staking tokens' || x.includes('liquid staked'))) return 'staked'
  if (c.some((x) => x.includes('wrapped') || x.includes('bridged') || x.includes('crypto-backed'))) return 'wrapped'
  return null
}

/** Paridade de stablecoin em dólar: distância de US$ 1. Fora disso (euro, real etc.) não mede. */
export function pegOf(r: TokenReport) {
  if (kindOf(r) !== 'stable') return null
  const c = (r.coin?.categories ?? []).map((x) => x.toLowerCase())
  if (!c.includes('usd stablecoin')) return null
  const p = r.market?.price ?? r.coin?.price
  if (!p) return null
  return { price: p, off: p - 1 }
}

/**
 * Alavancagem: dinheiro em apostas abertas (open interest) ÷ valor de mercado, e o lado que paga o funding.
 * O funding chega da CoinGecko em % por período de cada corretora: lido só como direção, nunca como número exato.
 */
export function leverageOf(r: TokenReport) {
  const l = r.leverage
  // Perpétuo de stablecoin mede a diferença entre dólares digitais, não aposta no token.
  if (!l || kindOf(r) === 'stable') return null
  const mcap = r.market?.mcap || r.coin?.mcap || r.market?.fdv || 0
  const share = l.oi > 0 && mcap > 0 ? l.oi / mcap : null
  const level = share == null ? null : share >= 0.2 ? 'high' : share >= 0.05 ? 'mid' : 'low'
  const f = l.funding
  const side = f == null || l.oi <= 0 ? null : f >= 0.02 ? 'longs' : f <= -0.005 ? 'shorts' : 'flat'
  const sideLine =
    side === 'longs'
      ? t('O funding está positivo: quem aposta na alta está pagando para manter a aposta. Sinal de euforia com dinheiro emprestado.')
      : side === 'shorts'
        ? t('O funding está negativo: quem aposta na queda está pagando. Se o preço subir, esses vendidos podem ser forçados a recomprar de uma vez.')
        : side === 'flat'
          ? t('O funding está perto do neutro: nenhum dos lados está pagando caro.')
          : null
  return { ...l, mcap, share, level, side, sideLine }
}

/** "yes" | "no" | desconhecido, para mint/freeze/honeypot. */
export function power(v: string | null | undefined): 'yes' | 'no' | null {
  if (v == null || v === '' || v === 'unknown') return null
  return v === 'no' ? 'no' : 'yes'
}

/** Quanto da oferta já circula (0–1) e de onde veio a conta. */
export function supplyOf(r: TokenReport) {
  const co = r.coin
  const m = r.market
  if (co?.circ && (co.max || co.total)) {
    const cap = co.max || co.total!
    return { share: Math.min(1, co.circ / cap), circ: co.circ, cap, hasMax: !!co.max, from: 'coin' as const }
  }
  if (m?.mcap && m.fdv && m.fdv > 0) return { share: Math.min(1, m.mcap / m.fdv), circ: null, cap: m.supply || null, hasMax: false, from: 'cap' as const }
  return null
}

/** Teto de emissão e ritmo: quantos tokens podem existir e quantos entraram em circulação nos últimos 30/90 dias. */
export function issuance(r: TokenReport) {
  const co = r.coin
  const m = r.market
  const mint = power(r.info?.mint_authority)
  let cap: 'fixed' | 'infinite' | 'mintable' | 'unknown' = 'unknown'
  let capAmount: number | null = null
  if (co?.max) (cap = 'fixed'), (capAmount = co.max)
  else if (co?.maxInfinite) cap = 'infinite'
  else if (mint === 'no') (cap = 'fixed'), (capAmount = co?.total || m?.supply || null)
  else if (mint === 'yes') cap = 'mintable'
  const now = co?.circ ?? null
  const ago = co?.circAgo
  const rate30 = now && ago?.d30 ? now / ago.d30 - 1 : null
  const rate90 = now && ago?.d90 ? now / ago.d90 - 1 : null
  const perDay = now && ago?.d30 ? (now - ago.d30) / 30 : null
  return { cap, capAmount, rate30, rate90, perDay }
}

/** As frases do teto e do ritmo (usadas na Anatomia e no quadro do caso). */
export function issuanceLines(r: TokenReport) {
  const x = issuance(r)
  const capLine =
    x.cap === 'fixed' && x.capAmount
      ? t('Teto fixo: {n} de tokens.', { n: amount(x.capAmount) })
      : x.cap === 'infinite'
        ? t('Sem teto: a emissão não tem limite.')
        : x.cap === 'mintable'
          ? t('Sem teto garantido: o criador ainda pode emitir mais.')
          : t('Teto de emissão não informado.')
  const flat = x.rate30 != null && Math.abs(x.rate30) < 0.005 && (x.rate90 == null || Math.abs(x.rate90) < 0.01)
  const rateLine =
    x.rate30 == null
      ? null
      : flat
        ? t('Ritmo: nenhum token novo entrou em circulação nos últimos {d} dias.', { d: x.rate90 != null ? 90 : 30 })
        : x.rate30 > 0
          ? t('Ritmo: a quantidade em circulação cresceu {p} nos últimos 30 dias (≈ {n} tokens novos por dia).', { p: pct(x.rate30, x.rate30 < 0.1 ? 1 : 0), n: amount(Math.max(0, x.perDay ?? 0)) })
          : t('Ritmo: a quantidade em circulação caiu {p} nos últimos 30 dias (queima ou recompra).', { p: pct(-x.rate30, 1) })
  return { ...x, capLine, rateLine, flat }
}

export function Anatomy({ r }: { r: TokenReport }) {
  const i = r.info
  if (!i) return null
  const mint = power(i.mint_authority)
  const freeze = power(i.freeze_authority)
  const honey = power(i.is_honeypot)
  const dev = num(i.developer_holding_percentage)
  const d = i.holders?.distribution_percentage
  const bands = d
    ? [
        { k: t('10 maiores'), v: num(d.top_10) ?? 0, c: C.red },
        { k: t('11ª–20ª'), v: num(d['11_20']) ?? 0, c: ORANGE },
        { k: t('21ª–40ª'), v: num(d['21_40']) ?? 0, c: C.gold },
        { k: t('todo o resto'), v: Math.max(0, num(d.rest) ?? 0), c: C.green },
      ]
    : null
  const sup = supplyOf(r)
  const m = r.market
  const score = i.gt_score ?? null
  const parts = i.gt_score_details ?? null
  const PART: Record<string, string> = { pool: t('Pool'), transaction: t('Negócios'), creation: t('Criação'), info: t('Informações'), holders: t('Detentores') }

  return (
    <>
      <SectionHead title={t('ANATOMIA DO TOKEN')} right={`${FATO} COINGECKO`} />

      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.xs }}>1 · {t('QUEM MANDA NO TOKEN')}</Mono>
      <Power q={t('O criador pode fabricar mais tokens?')} a={mint} bad={t('Sim: pode aumentar a oferta e diluir quem tem.')} good={t('Não: ninguém pode criar mais.')} />
      <Power q={t('Alguém pode congelar a sua carteira?')} a={freeze} bad={t('Sim: o token pode ser travado na sua carteira.')} good={t('Não.')} />
      <Power q={t('Dá para vender depois de comprar?')} a={honey == null ? null : honey === 'yes' ? 'yes' : 'no'} bad={t('A CoinGecko marcou como honeypot: compra, mas não vende.')} good={t('Sim, não foi marcado como honeypot.')} />
      {kindNote(r) ? (
        <View style={{ backgroundColor: C.note, borderLeftWidth: 3, borderLeftColor: C.gold, padding: S.s, marginTop: 6, borderRadius: 3 }}>
          <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, lineHeight: 18 }}>{kindNote(r)}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.m }}>
        <Explain term="mint" />
        <Explain term="freeze" />
        <Explain term="honeypot" />
      </View>
      {dev != null ? (
        <Row k={t('Com o criador agora')} v={`${dev.toLocaleString(loc(), { maximumFractionDigits: 2 })}%`} color={dev >= 5 ? C.red : C.ink} />
      ) : null}

      {bands ? (
        <>
          <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.l }}>2 · {t('COMO ESTÁ DIVIDIDO')}</Mono>
          <Body size={13} style={{ marginTop: 2 }}>
            {i.holders?.count ? t('{n} carteiras têm o token.', { n: i.holders.count.toLocaleString(loc()) }) + ' ' : ''}
            {t('As 10 maiores têm {p}%; todo o resto junto, {q}%.', { p: bands[0].v.toLocaleString(loc(), { maximumFractionDigits: 1 }), q: bands[3].v.toLocaleString(loc(), { maximumFractionDigits: 1 }) })}
          </Body>
          <View style={{ flexDirection: 'row', height: 14, marginTop: S.s, borderRadius: 3, overflow: 'hidden', backgroundColor: C.line }} accessibilityLabel={t('Divisão do token entre as carteiras')}>
            {bands.map((b) => (b.v > 0 ? <View key={b.k} style={{ flex: b.v, backgroundColor: b.c }} /> : null))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.m, rowGap: 2, marginTop: 6 }}>
            {bands.map((b) => (
              <View key={b.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: b.c }} />
                <Mono size={10}>{b.k} {b.v.toLocaleString(loc(), { maximumFractionDigits: 1 })}%</Mono>
              </View>
            ))}
          </View>
          <Mono size={9.5} style={{ marginTop: 4 }}>{t('INCLUI POOLS E COFRES: VEJA QUEM É QUEM NAS MAIORES CARTEIRAS ABAIXO')}</Mono>
        </>
      ) : null}

      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.l }}>3 · {t('QUANTO AINDA PODE CHEGAR AO MERCADO')}</Mono>
      {sup ? (
        <>
          <View style={{ height: 10, marginTop: S.s, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' }}>
            <View style={{ width: `${Math.max(1, sup.share * 100)}%`, height: 10, backgroundColor: C.ink }} />
          </View>
          <Body size={13} style={{ marginTop: 4 }}>
            {CALC}{' '}
            {sup.share >= 0.98
              ? t('Praticamente tudo já circula: não há uma fila de tokens para entrar depois.')
              : t('{p} já circula. Os outros {q} ainda podem entrar no mercado e diluir quem tem.', { p: pct(sup.share, 0), q: pct(1 - sup.share, 0) })}
          </Body>
          {sup.from === 'coin' ? (
            <Mono size={10} style={{ marginTop: 2 }}>
              {t('em circulação {a} · {l} {b}', { a: amount(sup.circ!), l: sup.hasMax ? t('máximo') : t('total'), b: amount(sup.cap) })}
              {sup.hasMax ? '' : ' · ' + t('sem teto máximo informado')}
            </Mono>
          ) : m ? (
            <Mono size={10} style={{ marginTop: 2 }}>{t('valor de mercado {a} · FDV {b} (se todos os tokens circulassem)', { a: usdShort(m.mcap ?? 0), b: usdShort(m.fdv ?? 0) })}</Mono>
          ) : null}
        </>
      ) : m?.supply ? (
        <Body size={13} style={{ marginTop: 2 }}>
          {mint === 'no'
            ? t('Oferta fixa: {n} tokens, e ninguém pode criar mais.', { n: amount(m.supply) })
            : t('Oferta atual: {n} tokens. A CoinGecko não informa quanto está travado.', { n: amount(m.supply) })}
        </Body>
      ) : (
        <Body size={13} color={C.mute} style={{ marginTop: 2 }}>{t('A CoinGecko não informa a oferta deste token.')}</Body>
      )}
      {(() => {
        const is = issuanceLines(r)
        return (
          <View style={{ marginTop: 6, gap: 2 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: 13, color: is.cap === 'fixed' ? C.ink : C.red }}>{is.capLine}</Text>
            {is.rateLine ? (
              <Text style={{ fontFamily: F.sans, fontSize: 13, color: is.rate30 != null && is.rate30 >= 0.05 ? C.red : C.body }}>
                {CALC} {is.rateLine}
                {is.flat && sup && sup.share < 0.98 ? ' ' + t('O resto está travado e pode ser liberado depois.') : ''}
              </Text>
            ) : null}
          </View>
        )
      })()}
      <Body size={12} color={C.mute} style={{ marginTop: 4 }}>{t('Calendário de desbloqueio e fatias de time e investidores: não informados pela CoinGecko.')}</Body>

      {score != null ? (
        <>
          <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.l }}>4 · {t('NOTA DE CONFIANÇA')}</Mono>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s, marginTop: 2 }}>
            <Text style={{ fontFamily: F.serif, fontSize: 30, color: score >= 70 ? C.green : score >= 40 ? C.gold : C.red }}>{Math.round(score)}</Text>
            <Mono size={TS.label}>/ 100 · GECKOTERMINAL{i.gt_verified ? ' · ' + t('VERIFICADO') : ''}</Mono>
          </View>
          {parts
            ? Object.entries(parts).map(([k, v]) => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, marginTop: 4 }}>
                  <Text style={{ width: 96, fontFamily: F.sans, fontSize: 12.5, color: C.body }}>{PART[k] ?? k}</Text>
                  <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' }}>
                    <View style={{ width: `${Math.max(2, v)}%`, height: 6, backgroundColor: v >= 70 ? C.green : v >= 40 ? C.gold : C.red }} />
                  </View>
                  <Mono size={10.5} color={v < 40 ? C.red : C.ink} bold style={{ width: 28, textAlign: 'right' }}>{Math.round(v)}</Mono>
                </View>
              ))
            : null}
          <Body size={12} color={C.mute} style={{ marginTop: 4 }}>{t('Nota da GeckoTerminal (CoinGecko) a partir da pool, dos negócios, da criação, das informações do projeto e dos detentores.')}</Body>
        </>
      ) : null}

      <Leverage r={r} n={score != null ? 5 : 4} />
    </>
  )
}

/** O que mint e freeze significam neste tipo de token. */
export function kindNote(r: TokenReport): string | null {
  const k = kindOf(r)
  const i = r.info
  const freeze = power(i?.freeze_authority) === 'yes'
  if (k === 'stable')
    return (
      t('Stablecoin: o emissor cria tokens quando alguém deposita dólares e queima no resgate, então a oferta sem teto é normal.') +
      (freeze ? ' ' + t('Mas o emissor pode congelar qualquer carteira (já fez em hacks e sanções): o seu saldo não é 100% livre. O risco aqui é o emissor, não um golpe.') : '')
    )
  if (k === 'staked') return t('Token de staking: o protocolo cria tokens quando alguém deposita SOL e queima no saque. A oferta acompanha os depósitos.') + (freeze ? ' ' + t('O congelamento está ativo: o protocolo pode travar saldos.') : '')
  if (k === 'wrapped') return t('Token embrulhado: quem guarda o ativo original cria e queima os tokens conforme depósitos e saques. O risco é quem guarda.') + (freeze ? ' ' + t('O congelamento está ativo: quem guarda pode travar saldos.') : '')
  return null
}

/**
 * Risco e recompensa com os números do próprio token: a mexida típica de um dia (mediana dos últimos 30 dias),
 * multiplicada pela alavancagem, e quantos desses dias teriam zerado uma aposta aberta na abertura do dia.
 * Aproximação: a liquidação real vem um pouco antes, por causa da margem de manutenção e das taxas.
 */
export function leverageMath(r: TokenReport) {
  const d = (r.candles ?? []).slice(-30).filter((c) => c[1] > 0)
  if (d.length < 10) return null
  const moves = d.map((c) => Math.abs(c[4] / c[1] - 1)).sort((a, b) => a - b)
  const typical = moves[Math.floor(moves.length / 2)]
  const down = d.map((c) => (c[1] - c[3]) / c[1])
  const up = d.map((c) => (c[2] - c[1]) / c[1])
  const rows = [2, 5, 10, 20].map((L) => ({
    L,
    day: Math.min(typical * L, 1),
    wipe: 1 / L,
    longs: down.filter((x) => x >= 1 / L).length,
    shorts: up.filter((x) => x >= 1 / L).length,
  }))
  return { days: d.length, typical, rows }
}

function Leverage({ r, n }: { r: TokenReport; n: number }) {
  const l = leverageOf(r)
  if (!l) return null
  const color = l.level === 'high' ? C.red : l.level === 'mid' ? ORANGE : C.ink
  return (
    <>
      <Mono size={TS.label} color={C.ink} bold style={{ marginTop: S.l }}>{n} · {t('APOSTAS ALAVANCADAS')}</Mono>
      {l.oi <= 0 ? (
        <Body size={13} style={{ marginTop: 2 }}>{t('Sem contratos perpétuos na Binance ou na Hyperliquid: o preço se move só com compra e venda de verdade.')}</Body>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.s, marginTop: 2 }}>
            <Text style={{ fontFamily: F.serif, fontSize: 30, color }}>{usdShort(l.oi)}</Text>
            {l.share != null ? <Mono size={TS.label} color={color} bold>≈ {pct(l.share, l.share < 0.1 ? 1 : 0)} {t('DO VALOR DO TOKEN')}</Mono> : null}
          </View>
          <Body size={13} style={{ marginTop: 2 }}>
            {l.level === 'high'
              ? t('Muito dinheiro emprestado apostando neste token. Uma queda pode liquidar quem aposta na alta e virar efeito dominó; uma alta pode fazer o mesmo com quem aposta na queda.')
              : l.level === 'mid'
                ? t('Há apostas alavancadas relevantes. Movimentos bruscos podem ser ampliados por liquidações.')
                : t('As apostas alavancadas são pequenas perto do valor do token.')}
          </Body>
          {l.sideLine ? <Body size={13} style={{ marginTop: 4 }}>{l.sideLine}</Body> : null}
          {l.venues.map((v) => (
            <Row key={v.name} k={v.name} v={usdShort(v.oi) + (v.funding != null ? ` · funding ${v.funding > 0 ? '+' : v.funding < 0 ? '−' : ''}${Math.abs(v.funding).toLocaleString(loc(), { maximumFractionDigits: 4 })}%` : '')} />
          ))}
          <RiskReward r={r} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.m }}>
            <Explain term="oi" />
            <Explain term="funding" />
          </View>
          <Body size={12} color={C.mute} style={{ marginTop: 4 }}>{t('Isto mede risco, não é sinal de compra ou venda. Alavancagem amplia ganhos e perdas: a maioria das liquidações é de quem entrou tarde.')}</Body>
        </>
      )}
    </>
  )
}

function RiskReward({ r }: { r: TokenReport }) {
  const m = leverageMath(r)
  if (!m) return null
  const cell = { fontFamily: F.mono, fontSize: 11.5, color: C.ink, textAlign: 'right' as const }
  const head = { fontFamily: F.mono, fontSize: 9.5, color: C.mute, textAlign: 'right' as const }
  return (
    <View style={{ marginTop: S.m }}>
      <Mono size={TS.label} color={C.ink} bold>{t('RISCO E RECOMPENSA, COM OS NÚMEROS DESTE TOKEN')}</Mono>
      <Body size={13} style={{ marginTop: 2 }}>
        {CALC} {t('Num dia típico dos últimos {n} dias, o preço mexeu {p} (para cima ou para baixo). A alavancagem multiplica isso nos dois sentidos.', { n: m.days, p: pct(m.typical, 1) })}
      </Body>
      <View style={{ flexDirection: 'row', marginTop: S.s, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Text style={[head, { width: 36, textAlign: 'left' }]}>{t('ALAV.')}</Text>
        <Text style={[head, { flex: 1 }]}>{t('DIA TÍPICO')}</Text>
        <Text style={[head, { flex: 1 }]}>{t('ZERA COM')}</Text>
        <Text style={[head, { flex: 1 }]}>{t('LONG ZERADO')}</Text>
        <Text style={[head, { flex: 1 }]}>{t('SHORT ZERADO')}</Text>
      </View>
      {m.rows.map((x) => (
        <View key={x.L} style={{ flexDirection: 'row', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <Text style={[cell, { width: 36, textAlign: 'left', fontFamily: F.monoBold }]}>{x.L}×</Text>
          <Text style={[cell, { flex: 1 }]}>±{pct(x.day, 0)}</Text>
          <Text style={[cell, { flex: 1 }]}>{pct(x.wipe, 0)}</Text>
          <Text style={[cell, { flex: 1.2, color: x.longs ? C.red : C.ink }]}>{x.longs}/{m.days}</Text>
          <Text style={[cell, { flex: 1.2, color: x.shorts ? C.red : C.ink }]}>{x.shorts}/{m.days}</Text>
        </View>
      ))}
      <Body size={12} color={C.mute} style={{ marginTop: 4 }}>
        {t('"Zera com": quanto o preço precisa ir contra a aposta. "Long/short zerado": em quantos dos últimos dias isso aconteceu, com a aposta aberta no começo do dia.')} {t('Na prática a corretora liquida um pouco antes (margem de manutenção e taxas). A recompensa é a mesma conta ao contrário, mas quem é liquidado não fica para ver a volta.')}
      </Body>
    </View>
  )
}

function Power({ q, a, bad, good }: { q: string; a: 'yes' | 'no' | null; bad: string; good: string }) {
  const color = a === 'yes' ? C.red : a === 'no' ? C.green : C.mute
  return (
    <View style={{ flexDirection: 'row', gap: S.s, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
      <Text style={{ width: 18, fontFamily: F.monoBold, fontSize: 14, color }}>{a === 'yes' ? '!' : a === 'no' ? '✓' : '?'}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: C.ink }}>{q}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: 13, color: a === 'yes' ? C.red : C.body }}>{a === 'yes' ? bad : a === 'no' ? good : t('A CoinGecko não informa.')}</Text>
      </View>
    </View>
  )
}

function Row({ k, v, color = C.ink }: { k: string; v: string; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: 'dashed' }}>
      <Text style={{ fontFamily: F.sansSemi, fontSize: 13.5, color: C.ink }}>{k}</Text>
      <Text style={{ fontFamily: F.monoBold, fontSize: 13, color }}>{v}</Text>
    </View>
  )
}
