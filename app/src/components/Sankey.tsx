import React from 'react'
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg'
import { C } from '../theme'
import { t } from '../lib/i18n'
import { USD, usdShort } from '../lib/analysis'

export type SItem = { name: string; usd: number; color: string }

/** Fluxo simples: entradas à esquerda, saídas à direita, pool no meio. */
export function Sankey({ ins, outs, width = 350, height = 230 }: { ins: SItem[]; outs: SItem[]; width?: number; height?: number }) {
  const total = Math.max(ins.reduce((s, x) => s + x.usd, 0), outs.reduce((s, x) => s + x.usd, 0), 1)
  const gap = 8
  const k = (height - 30 - gap * 3) / total
  const stack = (items: SItem[]) => {
    const use = items.filter((i) => i.usd > 0)
    const tot = use.reduce((s, i) => s + Math.max(4, i.usd * k), 0) + gap * Math.max(0, use.length - 1)
    let y = (height - tot) / 2
    return use.map((i) => {
      const h = Math.max(4, i.usd * k)
      const r = { ...i, y, h }
      y += h + gap
      return r
    })
  }
  /** Centro do rótulo de cada bloco, empurrado para baixo se colar no anterior (rótulo tem 2 linhas, ~26px). */
  const spread = <T extends { y: number; h: number }>(rows: T[]) => {
    let last = -1e9
    return rows.map((r) => {
      const c = Math.max(r.y + r.h / 2, last + 28)
      last = c
      return { ...r, c }
    })
  }
  const L = spread(stack(ins))
  const R = spread(stack(outs))
  const inH = ins.reduce((s, x) => s + x.usd * k, 0)
  const outH = outs.reduce((s, x) => s + x.usd * k, 0)
  const poolH = Math.max(inH, outH, 8)
  const py = (height - poolH) / 2
  const px0 = width / 2 - 7
  const px1 = width / 2 + 7
  let yi = py + (poolH - inH) / 2
  let yo = py + (poolH - outH) / 2
  const fmt = (v: number) => usdShort(v).replace(USD(), '')
  return (
    <Svg width={width} height={height}>
      <Rect x={px0} y={py} width={14} height={poolH} fill={C.ink} />
      <SvgText x={width / 2} y={py - 6} fontSize={9.5} fontWeight="600" fill={C.ink} textAnchor="middle">{t("POOL")}</SvgText>
      {L.map((i) => {
        const h = Math.max(1, i.usd * k)
        const d = `M108 ${i.y} C140 ${i.y},140 ${yi},${px0} ${yi} L${px0} ${yi + h} C140 ${yi + h},140 ${i.y + i.h},108 ${i.y + i.h}Z`
        yi += h
        return (
          <G key={'l' + i.name}>
            <Path d={d} fill={i.color} opacity={0.28} />
            <Rect x={104} y={i.y} width={4} height={i.h} fill={i.color} />
            <SvgText x={94} y={i.c - 1} fontSize={10.5} fontWeight="600" fill={C.ink} textAnchor="end">{i.name}</SvgText>
            <SvgText x={94} y={i.c + 11} fontSize={9.5} fill={C.green} textAnchor="end">+{fmt(i.usd)}</SvgText>
          </G>
        )
      })}
      {R.map((i) => {
        const h = Math.max(1, i.usd * k)
        const d = `M${px1} ${yo} C210 ${yo},210 ${i.y},242 ${i.y} L242 ${i.y + i.h} C210 ${i.y + i.h},210 ${yo + h},${px1} ${yo + h}Z`
        yo += h
        return (
          <G key={'r' + i.name}>
            <Path d={d} fill={i.color} opacity={0.28} />
            <Rect x={242} y={i.y} width={4} height={i.h} fill={i.color} />
            <SvgText x={256} y={i.c - 1} fontSize={10.5} fontWeight="600" fill={C.ink}>{i.name}</SvgText>
            <SvgText x={256} y={i.c + 11} fontSize={9.5} fill={C.red}>−{fmt(i.usd)}</SvgText>
          </G>
        )
      })}
    </Svg>
  )
}
