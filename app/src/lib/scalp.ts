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

/** Meio do canal de `n` velas terminando em `i`: (máxima + mínima) / 2. */
const mid = (c: Candle[], i: number, n: number) => {
  if (i < n - 1) return null
  let h = -Infinity, l = Infinity
  for (let j = i - n + 1; j <= i; j++) { h = Math.max(h, c[j][2]); l = Math.min(l, c[j][3]) }
  return (h + l) / 2
}

/**
 * Nuvem de Ichimoku (9, 26, 52): Tenkan e Kijun são meios de canal; as linhas da nuvem (Senkou A e B)
 * são desenhadas 26 velas à frente de onde foram calculadas — aqui, cada vela mostra a nuvem calculada 26 velas antes.
 */
export function ichimoku(c: Candle[]) {
  const tenkan = c.map((_, i) => mid(c, i, 9))
  const kijun = c.map((_, i) => mid(c, i, 26))
  const spanA = c.map((_, i) => (i >= 26 && tenkan[i - 26] != null && kijun[i - 26] != null ? (tenkan[i - 26]! + kijun[i - 26]!) / 2 : null))
  const spanB = c.map((_, i) => (i >= 26 ? mid(c, i - 26, 52) : null))
  return { tenkan, kijun, spanA, spanB }
}

/** Bandas de Bollinger (20 velas, 2 desvios): média simples e as bandas de cima e de baixo. */
export function bollinger(c: Candle[], n = 20, k = 2) {
  const midL: (number | null)[] = [], up: (number | null)[] = [], dn: (number | null)[] = []
  for (let i = 0; i < c.length; i++) {
    if (i < n - 1) { midL.push(null); up.push(null); dn.push(null); continue }
    const w = c.slice(i - n + 1, i + 1).map((x) => x[4])
    const m = w.reduce((s, v) => s + v, 0) / n
    const sd = Math.sqrt(w.reduce((s, v) => s + (v - m) ** 2, 0) / n)
    midL.push(m); up.push(m + k * sd); dn.push(m - k * sd)
  }
  return { mid: midL, up, dn }
}

/** Níveis de Fibonacci do movimento do período (da mínima à máxima, na ordem em que aconteceram). */
export function fibonacci(c: Candle[]): { r: number; v: number }[] {
  if (c.length < 3) return []
  let hi = 0, lo = 0
  c.forEach((x, i) => { if (x[2] > c[hi][2]) hi = i; if (x[3] < c[lo][3]) lo = i })
  const H = c[hi][2], L = c[lo][3]
  const upMove = lo < hi // subiu: os recuos são medidos a partir do topo
  return [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map((r) => ({ r, v: upMove ? H - (H - L) * r : L + (H - L) * r }))
}

/** MACD (12, 26, 9) na última vela: linha, sinal e histograma. Null se houver poucas velas. */
export function macd(c: Candle[]) {
  if (c.length < 35) return null
  const e12 = ema(c, 12), e26 = ema(c, 26)
  const line = c.map((_, i) => (e12[i] != null && e26[i] != null ? e12[i]! - e26[i]! : null)).filter((v): v is number => v != null)
  const k = 2 / 10
  let sig = line.slice(0, 9).reduce((s, v) => s + v, 0) / 9
  for (let i = 9; i < line.length; i++) sig = line[i] * k + sig * (1 - k)
  const last = line[line.length - 1]
  return { line: last, signal: sig, hist: last - sig }
}

/** Regressão linear dos fechamentos (mínimos quadrados) e o canal de 2 desvios em volta dela. */
export function regression(c: Candle[]) {
  const n = c.length
  if (n < 5) return null
  const xs = c.map((_, i) => i), ys = c.map((x) => x[4])
  const mx = (n - 1) / 2, my = ys.reduce((s, v) => s + v, 0) / n
  let num = 0, den = 0
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2 }
  const slope = den ? num / den : 0
  const line = xs.map((x) => my + slope * (x - mx))
  const sd = Math.sqrt(ys.reduce((s, v, i) => s + (v - line[i]) ** 2, 0) / n)
  return { line, up: line.map((v) => v + 2 * sd), dn: line.map((v) => v - 2 * sd), slopePct: my ? (slope * (n - 1)) / my : 0 }
}

/** Pivôs clássicos da janela: P = (máx + mín + fechamento) / 3; R1/S1 e R2/S2 em volta. */
export function pivots(c: Candle[]) {
  if (c.length < 3) return null
  const H = Math.max(...c.map((x) => x[2])), L = Math.min(...c.map((x) => x[3])), Cl = c[c.length - 1][4]
  const P = (H + L + Cl) / 3
  return { P, R1: 2 * P - L, S1: 2 * P - H, R2: P + (H - L), S2: P - (H - L) }
}

/** ATR (14): o tamanho médio de uma vela, contando os saltos entre velas. Em fração do preço. */
export function atr(c: Candle[], n = 14) {
  if (c.length <= n) return null
  const tr = c.slice(1).map((x, i) => Math.max(x[2] - x[3], Math.abs(x[2] - c[i][4]), Math.abs(x[3] - c[i][4])))
  let a = tr.slice(0, n).reduce((s, v) => s + v, 0) / n
  for (let i = n; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n
  const last = c[c.length - 1][4]
  return last ? a / last : null
}

/** Estocástico %K (14): onde o fechamento está dentro da faixa das últimas 14 velas (0 = no fundo, 100 = no topo). */
export function stoch(c: Candle[], n = 14) {
  if (c.length < n) return null
  const w = c.slice(-n)
  const H = Math.max(...w.map((x) => x[2])), L = Math.min(...w.map((x) => x[3]))
  return H > L ? ((c[c.length - 1][4] - L) / (H - L)) * 100 : 50
}
