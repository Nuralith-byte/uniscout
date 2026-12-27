import { isDate } from './format'

/** Дата внутри рассказа. Неполная («март 2026») остаётся без iso: угадывать день нельзя. */
export interface TextDate {
  start: number
  end: number
  iso: string | null
}

const MONTHS = [
  'январ|қаңтар|jan(uary)?$', 'феврал|ақпан|feb(ruary)?$', 'март|наурыз|mar(ch)?$', 'апрел|сәуір|apr(il)?$', 'ма[йя]$|мамыр|may$', 'июн|маусым|june?$',
  'июл|шілде|july?$', 'август|тамыз|aug(ust)?$', 'сентябр|қыркүйек|sept?(ember)?$', 'октябр|қазан|oct(ober)?$', 'ноябр|қараша|nov(ember)?$', 'декабр|желтоқсан|dec(ember)?$',
].map((names) => new RegExp(`^(${names})`, 'i'))
const monthOf = (word: string) => MONTHS.findIndex((month) => month.test(word)) + 1

const YEAR = String.raw`(20\d\d)(?:\s*(?:г|год\p{L}*|ж|жыл\p{L}*)(?!\p{L})\.?)?`
const WORD = String.raw`(\p{L}{3,20})(?!\p{L})\.?` // от «май» до «желтоқсанындағы». Без предела одно слово из тысяч букв вешает страницу
const DAY = String.raw`(\d{1,2})`
const anywhere = (pattern: string) => new RegExp(pattern, 'giu')

/** Как пишут даты, от самых полных. d — день, m — месяц, y — год, в том порядке, в каком они стоят в тексте. */
const WAYS: [RegExp, order: string][] = [
  [anywhere(String.raw`(20\d\d)-${DAY}-${DAY}`), 'ymd'],
  [anywhere(String.raw`${DAY}[./-]${DAY}[./-](20\d\d|\d\d)`), 'dmy'],
  [anywhere(String.raw`${YEAR},?\s+${DAY}\s+${WORD}`), 'ydm'],
  [anywhere(String.raw`${DAY}\s+${WORD},?\s+${YEAR}`), 'dmy'],
  [anywhere(String.raw`${WORD}\s+${DAY},?\s+${YEAR}`), 'mdy'],
  [anywhere(String.raw`${WORD},?\s+${YEAR}`), 'my'],
  [anywhere(String.raw`${DAY}\s+${WORD}`), 'dm'],
  [anywhere(String.raw`(\d\d)[./](\d\d)`), 'dm'], // «6.5» и «4.12» — это баллы
  [anywhere(YEAR), 'y'],
  [anywhere(WORD), 'm'],
]

export function findDates(text: string): TextDate[] {
  const found: TextDate[] = []
  for (const [way, order] of WAYS) {
    for (const match of text.matchAll(way)) {
      const start = match.index
      const end = start + match[0].length
      const part = (name: string) => (order.includes(name) ? match[order.indexOf(name) + 1] : undefined)
      const month = part('m') && (/^\d/.test(part('m')!) ? Number(part('m')) : monthOf(part('m')!))
      const isInsideNumber = /[\d.,/-]/.test(text[start - 1] ?? '') || /\d/.test(text[end] ?? '')
      const isInsideWord = order.startsWith('m') && /\p{L}/u.test(text[start - 1] ?? '')
      if (month === 0 || (order === 'dm' && Number(month) > 12) || isInsideNumber || isInsideWord || found.some((one) => start < one.end && end > one.start)) continue
      const pad = (value: string | number) => String(value).padStart(2, '0')
      const iso = order.length === 3 ? `${part('y')!.padStart(4, '20')}-${pad(month!)}-${pad(part('d')!)}` : ''
      found.push({ start, end, iso: isDate(iso) ? iso : null })
    }
  }
  return found
}
