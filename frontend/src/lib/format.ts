import type { Lang } from '../i18n'
import { NBSP } from '../i18n/ru'

// Браузеры знают казахский по-разному, поэтому месяцы и разделители свои, а не из Intl
const MONTHS: Record<Lang, string[]> = {
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  kk: ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
}
const SHORT: Record<Lang, string[]> = {
  ru: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  kk: ['қаң', 'ақп', 'нау', 'сәу', 'мам', 'мау', 'шіл', 'там', 'қыр', 'қаз', 'қар', 'жел'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}
/** «2027-01» → «янв»: подпись под столбиком. */
export const monthShort = (month: string, lang: Lang) => SHORT[lang][Number(month.slice(5, 7)) - 1]

const SYMBOLS: Record<string, string> = {
  USD: '$', EUR: '€', GBP: '£', KRW: '₩', TRY: '₺', CAD: 'C$', AUD: 'A$', HKD: 'HK$', CNY: 'CN¥', JPY: '¥',
}

/** 2027-01-06 — это день в календаре, а не момент времени: без часового пояса. */
const parse = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number)
  return { year, month: month - 1, day }
}

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Есть ли такой день в календаре: 2009-02-31 нет. */
export const isDate = (iso: string) => {
  const { year, month, day } = parse(iso)
  return /^\d{4}-\d\d-\d\d$/.test(iso) && isoDate(new Date(year, month, day)) === iso
}

/** Дата, сдвинутая на несколько дней. */
export const shiftDate = (iso: string, days: number) => {
  const { year, month, day } = parse(iso)
  return isoDate(new Date(year, month, day + days))
}

export function daysLeft(iso: string, today = new Date()): number {
  const { year, month, day } = parse(iso)
  return Math.round((Date.UTC(year, month, day) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000)
}

export function dayMonth(iso: string, lang: Lang): string {
  const { month, day } = parse(iso)
  return `${day}${NBSP}${MONTHS[lang][month]}`
}

export function fullDate(iso: string, lang: Lang): string {
  const { year } = parse(iso)
  return lang === 'kk' ? `${year} жылғы ${dayMonth(iso, lang)}` : `${dayMonth(iso, lang)} ${year}`
}

/** Год пишем, только если он не текущий. */
export const shortDate = (iso: string, lang: Lang, today = new Date()) =>
  iso.startsWith(`${today.getFullYear()}-`) ? dayMonth(iso, lang) : fullDate(iso, lang)

export const integer = (n: number, lang: Lang) =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, lang === 'en' ? ',' : NBSP)

export function money(amount: number, currency: string, lang: Lang): string {
  const value = integer(amount, lang)
  if (currency === 'KZT') return `${value}${NBSP}₸`
  const symbol = SYMBOLS[currency]
  return symbol ? symbol + value : `${value}${NBSP}${currency}`
}
