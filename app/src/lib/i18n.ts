/**
 * Idiomas do app. O texto-fonte no código é o português; inglês e espanhol vêm dos dicionários.
 * O app abre em inglês e o idioma muda no Perfil. Ao trocar, a árvore inteira é remontada
 * (ProfileProvider usa key={lang}), então t() pode ler o idioma atual direto deste módulo.
 */
import en from '../i18n/en'
import es from '../i18n/es'

export type Lang = 'en' | 'pt' | 'es'
export const LANGS: { id: Lang; name: string }[] = [
  { id: 'en', name: 'English (US)' },
  { id: 'pt', name: 'Português (Brasil)' },
  { id: 'es', name: 'Español' },
]

let cur: Lang = 'en'
export const getLang = () => cur
export const setLangNow = (l: Lang) => {
  cur = l
}
const LOCALE: Record<Lang, string> = { en: 'en-US', pt: 'pt-BR', es: 'es-ES' }
/** Código de localidade para números e datas. */
export const loc = () => LOCALE[cur]
/** Data curta para colunas: "16 DEZ" ou "16 DEZ 24", sem "de" nem ponto. */
export function shortDate(d: Date, sameYear: boolean) {
  const m = d.toLocaleDateString(loc(), { month: 'short' }).replace(/\./g, '').replace(/^de\s+/i, '').slice(0, 3)
  return `${String(d.getDate()).padStart(2, '0')} ${m}${sameYear ? '' : ' ' + String(d.getFullYear()).slice(2)}`.toUpperCase()
}

const DICT: Record<Exclude<Lang, 'pt'>, Record<string, string>> = { en, es }

/** Traduz um texto escrito em português. Variáveis entre chaves: t('{n} carteiras', { n: 3 }). */
export function t(s: string, v?: Record<string, string | number>): string {
  let o = cur === 'pt' ? s : DICT[cur][s] ?? s
  if (v) for (const k of Object.keys(v)) o = o.split(`{${k}}`).join(String(v[k]))
  return o
}

/** Singular ou plural pelo número. */
export const tp = (n: number, one: string, many: string, v?: Record<string, string | number>) => t(n === 1 ? one : many, { n: n.toLocaleString(loc()), ...v })
