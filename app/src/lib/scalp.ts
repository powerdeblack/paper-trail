/**
 * Contas de scalper sobre as velas do gráfico: médias móveis exponenciais, VWAP, RSI e os níveis de
 * suporte e resistência mais próximos do preço (topos e fundos locais). Só matemática sobre as velas; nada de previsão.
 */
import type { Candle } from './types'

/** Média móvel exponencial dos fechamentos. Começa na média simples das primeiras `n` velas. */
export function ema(c: Candle[], n: number): (number | null)[] {
  const out: (number | null)[] = []
  const k = 2 / (n + 1)
  let e: number | null = null
  for (let i = 0; i < c.length; i++) {
    if (i < n - 1) { out.push(null); continue }
    if (e == null) e = c.slice(0, n).reduce((s, x) => s + x[4], 0) / n
    else e = c[i][4] * k + e * (1 - k)
    out.push(e)
  }
  return out
}

/** VWAP do período: preço médio ponderado pelo volume, acumulado vela a vela (preço típico = (máx+mín+fech)/3). */
export function vwap(c: Candle[]): number[] {
  let pv = 0, v = 0
  return c.map((x) => {
    const tp = (x[2] + x[3] + x[4]) / 3
    pv += tp * x[5]
    v += x[5]
    return v > 0 ? pv / v : tp
  })
}

/** RSI de Wilder (14 velas). Null se houver poucas velas. */
export function rsi(c: Candle[], n = 14): number | null {
  if (c.length <= n) return null
  let g = 0, l = 0
  for (let i = 1; i <= n; i++) {
    const d = c[i][4] - c[i - 1][4]
    if (d > 0) g += d; else l -= d
  }
  g /= n; l /= n
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i][4] - c[i - 1][4]
    g = (g * (n - 1) + Math.max(0, d)) / n
    l = (l * (n - 1) + Math.max(0, -d)) / n
  }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l)
}

/**
 * Suporte e resistência: topos e fundos locais (a vela é a maior ou a menor entre as 3 de cada lado).
 * Resistência = topo mais próximo acima do preço; suporte = fundo mais próximo abaixo. Sem topo acima, usa a máxima do período.
 */
export function levels(c: Candle[], now: number): { sup: number | null; res: number | null } {
  const w = 3
  const tops: number[] = [], bots: number[] = []
  for (let i = w; i < c.length - w; i++) {
    const win = c.slice(i - w, i + w + 1)
    if (c[i][2] >= Math.max(...win.map((x) => x[2]))) tops.push(c[i][2])
    if (c[i][3] <= Math.min(...win.map((x) => x[3]))) bots.push(c[i][3])
  }
  const above = tops.filter((v) => v > now * 1.001).sort((a, b) => a - b)
  const below = bots.filter((v) => v < now * 0.999).sort((a, b) => b - a)
  const hi = Math.max(...c.map((x) => x[2]))
  const lo = Math.min(...c.map((x) => x[3]))
  return { res: above[0] ?? (hi > now * 1.001 ? hi : null), sup: below[0] ?? (lo < now * 0.999 ? lo : null) }
}
