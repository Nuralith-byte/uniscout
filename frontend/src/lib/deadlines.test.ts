import { expect, test } from 'vitest'
import type { Grant, UniversityCard } from '../api/client'
import type { Application } from './applications'
import { collectDeadlines, grantTiming, sortGrants, upcomingFirst } from './deadlines'

const today = new Date(2026, 11, 27)
const uni = (id: number, next_deadline: string | null) => ({ id, slug: `u${id}`, next_deadline }) as UniversityCard
const grant = (slug: string, over: Partial<Grant>) =>
  ({ slug, opens_on: null, closes_on: null, dates_status: 'unknown', ...over }) as Grant

test('у гранта понятно, что с датой', () => {
  const at = (over: Partial<Grant>) => grantTiming(grant('g', over), today)
  expect(at({ dates_status: 'confirmed', closes_on: '2027-01-15' })).toEqual({ state: 'open', date: '2027-01-15' })
  expect(at({ dates_status: 'confirmed', closes_on: '2026-12-27' })).toEqual({ state: 'open', date: '2026-12-27' })
  expect(at({ dates_status: 'confirmed', opens_on: '2027-01-10', closes_on: '2027-02-20' })).toEqual({ state: 'opens', date: '2027-02-20', opens: '2027-01-10' })
  expect(at({ dates_status: 'estimated', opens_on: '2027-07-13', closes_on: '2027-07-20' })).toEqual({ state: 'expected', date: '2027-07-20', opens: '2027-07-13' })
  expect(at({ dates_status: 'confirmed', closes_on: '2026-12-26' })).toEqual({ state: 'closed' })
  expect(at({ dates_status: 'estimated', closes_on: '2026-10-09' })).toEqual({ state: 'unknown' }) // прошлогодняя дата прошла, новой нет
  expect(at({ dates_status: 'with_admission' })).toEqual({ state: 'withAdmission' })
  expect(at({ dates_status: 'always' })).toEqual({ state: 'always' })
  expect(at({ dates_status: 'unknown' })).toEqual({ state: 'unknown' })
})

test('сначала гранты, на которые можно успеть, потом остальные', () => {
  const list = [
    grant('closed', { dates_status: 'confirmed', closes_on: '2026-12-01' }),
    grant('unknown', {}),
    grant('always', { dates_status: 'always' }),
    grant('july', { dates_status: 'estimated', closes_on: '2027-07-20' }),
    grant('january', { dates_status: 'confirmed', closes_on: '2027-01-15' }),
  ]
  expect(sortGrants(list, today).map((g) => g.slug)).toEqual(['january', 'july', 'always', 'unknown', 'closed'])
})

test('мои дедлайны: избранное и заявки по порядку, без повторов', () => {
  const unis = [uni(1, '2027-03-01'), uni(2, '2027-01-06'), uni(3, null), uni(4, '2027-01-10')]
  const grants = [grant('gks', { dates_status: 'estimated', closes_on: '2027-01-08' }), grant('other', { dates_status: 'confirmed', closes_on: '2027-01-02' })]
  const applications = [
    { kind: 'uni', ref: 2, status: 'sent' },
    { kind: 'grant', ref: 'gks', status: 'preparing' },
  ] as Application[]
  const mine = collectDeadlines({ unis, grants, favorites: [1, 2, 3], applications, today }).filter((d) => d.mine)
  expect(mine.map((d) => [d.to, d.date, d.expected, d.sent])).toEqual([
    ['/u/u2', '2027-01-06', false, true],
    ['/grants/gks', '2027-01-08', true, false],
    ['/u/u1', '2027-03-01', false, false],
  ])
})

test('раунды вуза: сначала ближайший, прошедшие в конце, в каком бы порядке они ни лежали в базе', () => {
  const round = (deadline_date: string) => ({ deadline_date })
  const rounds = ['2027-03-01', '2026-10-22', '2027-01-14', '2026-12-27', '2026-11-01'].map(round)
  expect(upcomingFirst(rounds, today).map((r) => r.deadline_date)).toEqual([
    '2026-12-27', '2027-01-14', '2027-03-01', '2026-11-01', '2026-10-22',
  ])
})
