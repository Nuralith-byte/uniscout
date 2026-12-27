import type { SearchParams, UniversityCard } from '../api/client'
import type { Profile } from './profile'

type Scores = Pick<Profile, 'sat' | 'ielts' | 'budget'>
export type Gap = { kind: 'sat' | 'ielts' | 'budget'; need: number | null }

/** Чего не хватает для вуза. Правила те же, что в поиске на сервере (catalog/service.py):
 * иначе вуз из списка «Подходят мне» показывал бы «Не хватает». */
export function gaps(uni: UniversityCard, me: Scores): Gap[] {
  const found: Gap[] = []
  const sat = uni.sat_min ?? uni.sat_p25
  const satMatters = uni.sat_required !== 'optional' && uni.sat_required !== 'not_used'
  if (satMatters && sat !== null && (me.sat ?? 0) < sat) found.push({ kind: 'sat', need: sat })
  if (uni.ielts_min !== null && (me.ielts ?? 0) < uni.ielts_min) found.push({ kind: 'ielts', need: uni.ielts_min })
  const affordable = me.budget === null || (uni.tuition_usd !== null && uni.tuition_usd <= me.budget)
  if (!affordable && uni.grant_level !== 'full') found.push({ kind: 'budget', need: uni.tuition_usd })
  return found
}

/** Те же условия для запроса к серверу. Несданный экзамен — это самый низкий балл шкалы. */
export const fitParams = (me: Scores): SearchParams => ({
  sat: me.sat ?? 400,
  ielts: me.ielts ?? 0,
  ...(me.budget !== null && { max_tuition_usd: me.budget }),
  or_full_grant: true,
})
