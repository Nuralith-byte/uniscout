import type { SearchParams, UniversityCard } from '../api/client'
import type { Profile } from './profile'

type Scores = Pick<Profile, 'sat' | 'ielts' | 'budget'>
export type Gap = { kind: 'sat' | 'ielts' | 'budget'; need: number | null }

/** Какие баллы нужны. SAT называем, только если без него не примут. */
export function needs(uni: UniversityCard) {
  const satMatters = uni.sat_required !== 'optional' && uni.sat_required !== 'not_used'
  return { sat: satMatters ? (uni.sat_min ?? uni.sat_p25) : null, ielts: uni.ielts_min }
}

/** Чего не хватает для вуза. Правила те же, что в поиске на сервере (catalog/service.py):
 * иначе вуз из списка «Подходят мне» показывал бы «Не хватает». */
export function gaps(uni: UniversityCard, me: Scores): Gap[] {
  const found: Gap[] = []
  const { sat, ielts } = needs(uni)
  if (sat !== null && (me.sat ?? 0) < sat) found.push({ kind: 'sat', need: sat })
  if (ielts !== null && (me.ielts ?? 0) < ielts) found.push({ kind: 'ielts', need: ielts })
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
