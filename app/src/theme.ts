export const C = {
  paper: '#F3ECDD',
  card: '#FFFFFF',
  line: '#D9D1C3',
  ink: '#1F2B28',
  body: '#3A4541',
  mute: '#69695C',
  red: '#B4472F',
  green: '#2B7652',
  gold: '#8A5E10',
  purple: '#6A4BC4',
  hl: 'rgba(243,212,106,0.75)',
  note: '#FFF9E0',
}

/**
 * Tipografia pensada para leitura leve no celular:
 * Fraunces nos títulos (a voz do dossiê), DM Sans no texto, nos rótulos e nas linhas de detalhe (aberta, amigável),
 * DM Mono só nos números em destaque (preços e valores alinham coluna com coluna).
 * `mono` e `monoMed` ficaram com a DM Sans de propósito: texto corrido em fonte de máquina de escrever cansa.
 */
export const F = {
  serif: 'Fraunces_700Bold',
  serifSemi: 'Fraunces_600SemiBold',
  mono: 'DMSans_400Regular',
  monoMed: 'DMSans_500Medium',
  monoBold: 'DMMono_500Medium',
  sans: 'DMSans_400Regular',
  sansMed: 'DMSans_500Medium',
  sansSemi: 'DMSans_600SemiBold',
  sansBold: 'DMSans_700Bold',
}

/** Espaçamento em múltiplos de 4: uma régua só para o app inteiro. */
export const S = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 }
/** Escala de texto: poucos tamanhos, sempre os mesmos. */
export const TS = { display: 44, h1: 30, h2: 21, body: 15, small: 13, label: 11.5 }
