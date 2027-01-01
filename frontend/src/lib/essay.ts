import type { Grant, UniversityCard } from '../api/client'
import { createStore } from './store'

/** Черновики эссе. Агент их не пишет и не правит: только считает и показывает, что проверить. */
export const essays = createStore('uniscout.essays', (raw): Record<string, string> =>
  raw && typeof raw === 'object' && !Array.isArray(raw)
    ? Object.fromEntries(Object.entries(raw).filter((pair): pair is [string, string] => typeof pair[1] === 'string'))
    : {},
)

export interface EssayPart {
  key: string // одно эссе Common App и UCAS уходит во все вузы системы, остальным пишут отдельно
  unit: 'words' | 'chars'
  min: number | null
  max: number | null
}

/** Лимиты и откуда они взяты — docs/13-agent.md. */
export const UCAS_TOTAL = 4000

type Target = { uni?: Pick<UniversityCard, 'id' | 'application_system'>; grant?: Pick<Grant, 'slug'> }

export function essayParts({ uni, grant }: Target): EssayPart[] {
  if (uni?.application_system === 'common_app') return [{ key: 'common_app', unit: 'words', min: 250, max: 650 }]
  if (uni?.application_system === 'ucas') return [1, 2, 3].map((n) => ({ key: `ucas:${n}`, unit: 'chars', min: 350, max: UCAS_TOTAL }))
  return [{ key: uni ? `uni:${uni.id}` : grant ? `grant:${grant.slug}` : 'draft', unit: 'words', min: null, max: null }]
}

export const length = (text: string, unit: EssayPart['unit']) =>
  unit === 'chars' ? text.trim().length : (text.trim().match(/\S+/g) ?? []).length

export interface EssayNote {
  key: string
  id: 'short' | 'long' | 'total' | 'names' | 'placeholder' | 'cyrillic'
  values: (string | number)[]
}

const letter = /[\p{L}\d]/u

/** Короткое имя ищем отдельным словом и с теми же буквами: «MIT» есть внутри «commit». */
function mentions(text: string, low: string, uni: Pick<UniversityCard, 'name_en' | 'short_name'>): boolean {
  if (low.includes(uni.name_en.replace(/^The /, '').toLowerCase())) return true
  const short = uni.short_name
  if (!short) return false
  for (let at = text.indexOf(short); at >= 0; at = text.indexOf(short, at + 1))
    if (!letter.test(text[at - 1] ?? '') && !letter.test(text[at + short.length] ?? '')) return true
  return false
}

export function essayNotes(
  parts: EssayPart[],
  texts: Record<string, string>,
  unis: Pick<UniversityCard, 'id' | 'name_en' | 'short_name'>[] = [],
  uni?: Pick<UniversityCard, 'id'>,
): EssayNote[] {
  const notes: EssayNote[] = []
  let total = 0
  for (const { key, unit, min, max } of parts) {
    const text = texts[key]?.trim()
    if (!text) continue
    const add = (id: EssayNote['id'], ...values: EssayNote['values']) => notes.push({ key, id, values })
    const size = length(text, unit)
    if (min !== null && size < min) add('short', min - size)
    if (max !== null && size > max) add('long', size - max)

    const before = total
    if (unit === 'chars') total += size
    if (parts.length > 1 && before <= UCAS_TOTAL && total > UCAS_TOTAL && size <= UCAS_TOTAL) add('total', total - UCAS_TOTAL)

    const forGrant = key.startsWith('grant:') // пишут и на других языках, а вуз в таком письме называют
    const own = key.startsWith('uni:') ? uni?.id : undefined // в общем эссе нельзя назвать и свой вуз
    const low = text.toLowerCase() // один раз на весь список: вузов сотни, а проверка идёт на каждую букву
    const named = forGrant ? [] : unis.filter((one) => one.id !== own && mentions(text, low, one))
    if (named.length) add('names', named.map((one) => one.name_en).join(', '))
    const blank = text.match(/\[[^\]\n]{0,60}\]|<[^>\n]{1,60}>|_{3,}|\bxxx+\b|\blorem ipsum\b|\btodo\b/i)
    if (blank) add('placeholder', blank[0])
    const foreign = !forGrant && text.match(/[\p{Script=Cyrillic}-]*\p{Script=Cyrillic}[\p{Script=Cyrillic}-]*/u)
    if (foreign) add('cyrillic', foreign[0])
  }
  return notes
}
