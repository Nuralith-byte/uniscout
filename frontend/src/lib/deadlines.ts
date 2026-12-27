import type { Grant, UniversityCard } from '../api/client'
import type { Application } from './applications'
import { daysLeft } from './format'

/** Когда подавать на грант. date — последний день, opens — первый, если приём ещё не начался. */
export type GrantTiming =
  | { state: 'open' | 'opens' | 'expected'; date: string; opens?: string }
  | { state: 'withAdmission' | 'always' | 'unknown' | 'closed' }

export function grantTiming(grant: Grant, today = new Date()): GrantTiming {
  const { dates_status: status, opens_on: opens, closes_on: date } = grant
  if (status === 'with_admission') return { state: 'withAdmission' }
  if (status === 'always') return { state: 'always' }
  if (status === 'unknown' || !date) return { state: 'unknown' }
  if (daysLeft(date, today) < 0) return { state: status === 'confirmed' ? 'closed' : 'unknown' }
  const later = opens && daysLeft(opens, today) > 0 ? { opens } : {}
  if (status === 'estimated') return { state: 'expected', date, ...later }
  return { state: 'opens' in later ? 'opens' : 'open', date, ...later }
}

const LAST = ['withAdmission', 'always', 'unknown', 'closed']

export function sortGrants<G extends Grant>(grants: G[], today = new Date()): G[] {
  const place = (grant: G) => {
    const timing = grantTiming(grant, today)
    return 'date' in timing ? `0${timing.date}` : `1${LAST.indexOf(timing.state)}`
  }
  return [...grants].sort((a, b) => place(a).localeCompare(place(b)))
}

/** Раунды вуза: будущие от ближайшего, за ними прошедшие. */
export function upcomingFirst<R extends { deadline_date: string }>(rounds: R[], today = new Date()): R[] {
  const byDate = [...rounds].sort((a, b) => a.deadline_date.localeCompare(b.deadline_date))
  const isPast = (round: R) => daysLeft(round.deadline_date, today) < 0
  return [...byDate.filter((round) => !isPast(round)), ...byDate.filter(isPast).reverse()]
}

export interface DeadlineItem {
  to: string
  date: string
  expected: boolean // дата по прошлому году, новую ещё не объявили
  mine: boolean
  sent: boolean
  uni?: UniversityCard
  grant?: Grant
}

export function collectDeadlines(from: {
  unis: UniversityCard[]
  grants: Grant[]
  favorites: number[]
  applications: Application[]
  today?: Date
}): DeadlineItem[] {
  const find = (kind: string, ref: number | string) => from.applications.find((a) => a.kind === kind && a.ref === ref)
  const items: DeadlineItem[] = []
  for (const uni of from.unis) {
    if (!uni.next_deadline) continue
    const app = find('uni', uni.id)
    items.push({
      to: `/u/${uni.slug}`,
      date: uni.next_deadline,
      expected: false,
      mine: !!app || from.favorites.includes(uni.id),
      sent: !!app && app.status !== 'preparing',
      uni,
    })
  }
  for (const grant of from.grants) {
    const timing = grantTiming(grant, from.today)
    if (!('date' in timing)) continue
    const app = find('grant', grant.slug)
    items.push({
      to: `/grants/${grant.slug}`,
      date: timing.date,
      expected: timing.state === 'expected',
      mine: !!app,
      sent: !!app && app.status !== 'preparing',
      grant,
    })
  }
  return items.sort((a, b) => a.date.localeCompare(b.date))
}
