import { createStore, useStore } from '../lib/store'
import { en } from './en'
import { kk } from './kk'
import { ru, type Dict } from './ru'

export type Lang = 'kk' | 'ru' | 'en'

export const LANGS: { code: Lang; short: string; name: string }[] = [
  { code: 'kk', short: 'ҚАЗ', name: 'Қазақша' },
  { code: 'ru', short: 'РУС', name: 'Русский' },
  { code: 'en', short: 'ENG', name: 'English' },
]
const DICTS: Record<Lang, Dict> = { kk, ru, en }

/** Компьютер часто настроен на английский, хотя человеку удобнее казахский или русский: берём тот из них, что в списке выше. */
export function guessLang(preferred: readonly string[]): Lang {
  const known = preferred.map((tag) => tag.slice(0, 2).toLowerCase())
  const local = known.find((code): code is Lang => code === 'kk' || code === 'ru')
  return local ?? (known.includes('en') ? 'en' : 'ru')
}

export const language = createStore('uniscout.lang', (raw): Lang =>
  LANGS.some(({ code }) => code === raw) ? (raw as Lang) : guessLang(globalThis.navigator?.languages ?? []),
)

export const useLang = () => useStore(language)
export const useT = () => DICTS[useLang()]

const FALLBACK: Record<Lang, Lang[]> = { ru: ['ru', 'en', 'kk'], kk: ['kk', 'ru', 'en'], en: ['en', 'ru', 'kk'] }

/** «2 300 €» в таблице набирают с обычными пробелами. Меняем их на неразрывные, иначе число порвётся на две строки. */
const glue = (text: string) => text.replace(/(\d) (?=\d{3}(?!\d)|[€$₸£¥₩%])/g, '$1\u00a0')

type Texts<F extends string> = { [K in `${F}_${Lang}`]?: string | null }

/** Текст из базы: колонки name_ru, name_kk, name_en. Нет перевода — берём ближайший понятный язык. */
export function local<F extends string>(row: Texts<F>, field: F, lang: Lang): string {
  for (const code of FALLBACK[lang]) {
    const text = row[`${field}_${code}`]
    if (text) return glue(text)
  }
  return ''
}

/** Условия и шаги гранта: в базе каждый пункт с новой строки. */
export const localLines = <F extends string>(row: Texts<F>, field: F, lang: Lang): string[] =>
  local(row, field, lang).split('\n').filter((line) => line.trim())
