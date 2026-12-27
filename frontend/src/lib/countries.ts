import names from '../geo/countries.json'
import type { Lang } from '../i18n'

const NAMES: Record<string, string[]> = names
const ORDER: Lang[] = ['ru', 'kk', 'en'] // порядок названий в countries.json

export const countryName = (code: string, lang: Lang) => NAMES[code]?.[ORDER.indexOf(lang)] ?? code
