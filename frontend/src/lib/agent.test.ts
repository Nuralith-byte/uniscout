import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import type { Grant, UniversityCard } from '../api/client'
import { describe } from './achievement'
import { en } from '../i18n/en'
import { kk } from '../i18n/kk'
import { ru } from '../i18n/ru'
import { askBy, byDeadline, check, checkText, firstTasks, planTasks, progress, suggest, type CheckId, type Me, type Value } from './agent'
import type { Application, Doc } from './applications'
import type { Form } from './form'

const today = new Date(2026, 11, 27)
// Часы стоят: год в датах пишется, только если он не текущий, и без этого тест упал бы 1 января
beforeAll(() => void vi.setSystemTime(today))
afterAll(() => void vi.useRealTimers())
const uni = (over: Partial<UniversityCard> = {}) =>
  ({
    id: 1, slug: 'one', name_en: 'One University', sat_required: 'optional', sat_min: null, sat_p25: null, sat_p75: null, ielts_min: null, toefl_ibt_min: null,
    gpa_min: null, tuition_usd: null, grant_level: null, next_deadline: '2027-03-01', application_system: 'direct', ...over,
  }) as UniversityCard
const grant = (over: Partial<Grant> = {}) =>
  ({ slug: 'gks', level: 'full', kind: 'grant', opens_on: null, closes_on: '2027-02-20', dates_status: 'confirmed', degree_levels: ['bachelor'], ...over }) as Grant
const docs = (...undone: string[]): Doc[] => ['passport', 'transcript', 'english', 'essay', 'references'].map((id) => ({ id, done: !undone.includes(id) }))
const app = (over: Partial<Application> = {}) => ({ kind: 'uni', ref: 1, status: 'preparing', sentOn: null, docs: docs(), ticks: [], ...over }) as Application
const fullForm: Form = {
  lastName: 'Akhmetova', firstName: 'Aliya', born: '2009-05-17', citizenship: 'Kazakhstan', email: 'aliya@example.com', phone: '+77011234567',
  address: 'Almaty', school: 'School No. 25', graduation: '2027', major: 'Computer Science', ieltsDate: '2026-03-12', exams: '',
}
const me = (over: Partial<Me['me']> = {}, form: Partial<Form> = {}): Me => ({
  me: { sat: 1400, ielts: 6.5, budget: null, unt: null, gpa: 4.8, achievements: [describe('Грамота')], ...over },
  form: { ...fullForm, ...form },
  essays: {},
})
const ids = (target: { uni?: UniversityCard; grant?: Grant }, who = me(), one = app()) =>
  check({ app: one, ...target, who, today }).map((found) => `${found.weight} ${found.id}`)

test('всё готово: остаётся только срок', () => {
  expect(check({ app: app(), uni: uni(), who: me(), today })).toEqual([{ id: 'deadline', weight: 'ok', values: [{ date: '2027-03-01' }, 64] }])
})

test('срок: скоро, неизвестен', () => {
  expect(ids({ uni: uni({ next_deadline: '2027-01-02' }) })).toEqual(['risk deadlineSoon'])
  expect(ids({ uni: uni({ next_deadline: null }) })).toEqual(['todo deadlineUnknown'])
})

test('SAT ниже минимума не пропускает, а ниже обычного балла только предупреждает', () => {
  const sat = (need: Partial<UniversityCard>, mine: number | null) =>
    check({ app: app(), uni: uni(need), who: me({ sat: mine }), today }).find((one) => one.id.startsWith('sat'))
  const required = { sat_required: 'required' }
  expect(sat({ ...required, sat_min: 1300 }, 1200)).toEqual({ id: 'satLow', weight: 'stop', values: [1300, 1200] })
  expect(sat({ ...required, sat_min: 1300 }, null)).toEqual({ id: 'satMissing', weight: 'stop', values: [1300] })
  expect(sat({ ...required, sat_p25: 1520, sat_p75: 1580 }, 1400)).toEqual({ id: 'satRisk', weight: 'risk', values: [1520, 1580, 1400] })
  expect(sat({ ...required, sat_p25: 1520, sat_p75: 1580 }, null)).toEqual({ id: 'satMissingRange', weight: 'stop', values: [1520, 1580] })
  expect(sat({ ...required, sat_min: 1350, sat_p25: 1400, sat_p75: 1550 }, 1360)).toMatchObject({ id: 'satRisk' })
  expect(sat({ ...required, sat_min: 1300 }, 1400)).toEqual({ id: 'satOk', weight: 'ok', values: [1400] })
  expect(sat(required, null)).toEqual({ id: 'satMissingAny', weight: 'stop', values: [] })
  // Необязательный SAT: слабый балл лучше не показывать
  expect(sat({ sat_p25: 1450, sat_p75: 1550 }, 1200)).toEqual({ id: 'satSkip', weight: 'ok', values: [1450, 1550, 1200] })
  expect(sat({ sat_p25: 1450, sat_p75: 1550 }, null)).toBeUndefined()
  expect(sat({ sat_required: 'not_used', sat_min: 1300 }, 900)).toBeUndefined()
})

test('английский: балл, срок сертификата и TOEFL вместо IELTS', () => {
  const english = (need: Partial<UniversityCard>, who: Me) =>
    check({ app: app(), uni: uni(need), who, today }).find((one) => /ielts|toefl/.test(one.id))
  const need = { ielts_min: 6.5, toefl_ibt_min: 80 }
  expect(english(need, me())).toEqual({ id: 'ieltsOk', weight: 'ok', values: [6.5, 6.5] })
  expect(english(need, me({ ielts: 6 }))).toEqual({ id: 'ieltsLow', weight: 'stop', values: [6.5, 6] })
  expect(english(need, me({ ielts: null }))).toEqual({ id: 'ieltsMissing', weight: 'stop', values: [6.5] })
  // Сдан 10.02.2025, срок подачи 01.03.2027: сертификат уже не действует
  expect(english(need, me({}, { ieltsDate: '2025-02-10' }))).toEqual({ id: 'ieltsExpired', weight: 'stop', values: [{ date: '2027-02-10' }] })
  expect(english(need, me({ ielts: null }, { exams: 'HSK 4, TOEFL 95' }))).toEqual({ id: 'toeflOk', weight: 'ok', values: [95, 80] })
  expect(english(need, me({ ielts: null }, { exams: 'TOEFL 70' }))).toEqual({ id: 'toeflLow', weight: 'stop', values: [80, 70] })
  expect(english(need, me({ ielts: null }, { exams: 'TOEFL 4.5' }))).toEqual({ id: 'toeflScale', weight: 'todo', values: [80] })
  expect(english({ ielts_min: 6.5 }, me({ ielts: null }, { exams: 'TOEFL 95' }))).toEqual({ id: 'toeflUnknown', weight: 'risk', values: [6.5] })
  expect(english({}, me({ ielts: null }))).toBeUndefined()
})

test('средний балл и деньги', () => {
  expect(ids({ uni: uni({ gpa_min: 4.5 }) }, me({ gpa: 4 }))).toContain('stop gpaLow')
  expect(ids({ uni: uni({ gpa_min: 4.5 }) }, me({ gpa: null }))).toContain('todo gpaMissing')
  expect(ids({ uni: uni({ gpa_min: 4.5 }) })).toEqual(['ok deadline'])

  const costly = { tuition_usd: 40_000 }
  expect(ids({ uni: uni(costly) }, me({ budget: 10_000 }))).toContain('risk moneyShort')
  expect(ids({ uni: uni({ ...costly, grant_level: 'partial' }) }, me({ budget: 10_000 }))).toContain('risk moneyDiscount')
  expect(ids({ uni: uni({ ...costly, grant_level: 'full' }) }, me({ budget: 10_000 }))).toContain('risk moneyGrant')
  expect(ids({ uni: uni(costly) }, me({ budget: 50_000 }))).toEqual(['ok deadline'])
  expect(ids({ uni: uni(costly) })).toEqual(['ok deadline']) // бюджет не указан
})

test('анкета, достижения, документы и эссе', () => {
  expect(check({ app: app(), uni: uni(), who: me({}, { email: '', school: 'Школа 25' }), today })).toContainEqual({ id: 'form', weight: 'todo', values: [2] })
  expect(ids({ uni: uni() }, me({ achievements: [] }))).toContain('risk noAchievements')
  expect(ids({ uni: uni() }, me({ achievements: [describe('Помогаю бабушкам')] }))).toContain('todo achievements')
  expect(check({ app: app({ docs: docs('essay', 'passport') }), uni: uni(), who: me(), today })).toContainEqual({ id: 'docs', weight: 'todo', values: [2] })
  expect(check({ app: app(), uni: uni(), who: { ...me(), essays: { 'uni:1': 'Моё эссе' } }, today })).toContainEqual({ id: 'essay', weight: 'todo', values: [1] })
})

test('у гранта проверяется срок приёма', () => {
  const g = (over: Partial<Grant>) => ids({ grant: grant(over) }, me(), app({ kind: 'grant', ref: 'gks' }))
  expect(g({})).toEqual(['ok deadline'])
  expect(g({ closes_on: '2026-12-01' })).toEqual(['stop grantClosed'])
  expect(g({ opens_on: '2027-01-10' })).toEqual(['ok grantOpens'])
  expect(g({ dates_status: 'estimated' })).toEqual(['risk grantExpected'])
  expect(g({ dates_status: 'with_admission', closes_on: null })).toEqual(['ok grantWithAdmission'])
  expect(g({ dates_status: 'always', closes_on: null })).toEqual(['ok grantAlways'])
  expect(g({ dates_status: 'unknown', closes_on: null })).toEqual(['todo deadlineUnknown'])
})

test('сначала важное: что мешает, что сделать, где риск, что в порядке', () => {
  const found = ids({ uni: uni({ sat_required: 'required', sat_min: 1500, tuition_usd: 90_000 }) }, me({ budget: 1000 }), app({ docs: docs('essay') }))
  expect(found).toEqual(['stop satLow', 'todo docs', 'risk moneyShort', 'ok deadline'])
})

test('готовность считается по документам, анкете и достижениям', () => {
  const one = app({ docs: docs('essay') })
  expect(progress({ app: one, uni: uni() }, check({ app: one, uni: uni(), who: me({}, { email: '' }), today }))).toEqual({ done: 5, total: 7 })
  expect(progress({ app: app(), uni: uni() }, check({ app: app(), uni: uni(), who: me(), today }))).toEqual({ done: 7, total: 7 })
})

const tasksOf = (all: { app: Application; uni?: UniversityCard; grant?: Grant }[], who = me()) =>
  planTasks(all, who, today).map((task) => [task.key, task.due, task.apps.length])

test('план: запас дней до срока, общие документы один раз', () => {
  const first = app({ docs: docs('passport', 'references', 'transcript', 'essay') })
  const second = app({ ref: 2, docs: docs('passport', 'references') })
  expect(tasksOf([{ app: first, uni: uni() }, { app: second, uni: uni({ id: 2, next_deadline: '2027-04-15' }) }])).toEqual([
    ['doc:passport', '2027-01-30', 2],
    ['doc:references:uni:1', '2027-01-30', 1],
    ['doc:transcript', '2027-02-15', 1],
    ['doc:essay:uni:1', '2027-02-15', 1],
    ['send:uni:1', '2027-02-26', 1],
    ['doc:references:uni:2', '2027-03-16', 1],
    ['send:uni:2', '2027-04-12', 1],
  ])
})

test('если запас уже вышел, дело нужно делать сегодня', () => {
  expect(tasksOf([{ app: app({ docs: docs('references') }), uni: uni({ next_deadline: '2027-01-06' }) }])).toEqual([
    ['doc:references:uni:1', '2026-12-27', 1],
    ['send:uni:1', '2027-01-03', 1],
  ])
})

test('экзамен в плане один, с самым высоким нужным баллом, и заменяет строку про сертификат', () => {
  const need = (id: number, ielts_min: number) => ({ app: app({ ref: id, docs: docs('english') }), uni: uni({ id, ielts_min, sat_required: 'required', sat_min: 1300 }) })
  const plan = planTasks([need(1, 6.5), need(2, 7)], me({ ielts: 6, sat: null }), today)
  expect(plan.filter((task) => !task.key.startsWith('send')).map(({ key, due, need: score }) => [key, due, score])).toEqual([
    ['sat', '2027-01-30', 1300],
    ['ielts', '2027-02-08', 7],
  ])
})

test('эссе Common App одно на все его вузы', () => {
  const one = (id: number) => ({ app: app({ ref: id, docs: docs('essay') }), uni: uni({ id, application_system: 'common_app' }) })
  expect(tasksOf([one(1), one(2)])[0]).toEqual(['doc:essay:common_app', '2027-02-15', 2])
})

test('отправленные заявки и закрытые гранты в план не попадают, без срока — в конце', () => {
  const all = [
    { app: app({ status: 'sent', docs: docs('essay') }), uni: uni() },
    { app: app({ kind: 'grant', ref: 'gks', docs: docs('essay') } as Partial<Application>), grant: grant({ closes_on: '2026-12-01' }) },
    { app: app({ ref: 3, docs: docs('essay') }), uni: uni({ id: 3, next_deadline: null }) },
    { app: app({ ref: 4, docs: docs('essay') }), uni: uni({ id: 4 }) },
  ]
  expect(tasksOf(all)).toEqual([
    ['doc:essay:uni:4', '2027-02-15', 1],
    ['send:uni:4', '2027-02-26', 1],
    ['doc:essay:uni:3', null, 1],
    ['send:uni:3', null, 1],
  ])
})

test('анкета и достижения — одно дело на все заявки', () => {
  const plan = tasksOf([{ app: app(), uni: uni() }, { app: app({ ref: 2 }), uni: uni({ id: 2, next_deadline: '2027-02-01' }) }], me({ achievements: [] }, { phone: '' }))
  expect(plan.slice(0, 2)).toEqual([
    ['form', '2027-01-25', 2],
    ['achievements', '2027-01-25', 2],
  ])
})

test('длинный план сначала короткий, но ради одного-двух дел кнопка «Показать все» не нужна', () => {
  const tasks = (count: number) => Array.from({ length: count }, (_, at) => at)
  for (const count of [0, 6, 7, 8]) expect(firstTasks(tasks(count))).toHaveLength(count)
  expect(firstTasks(tasks(9))).toEqual([0, 1, 2, 3, 4, 5])
})

test('дела стоят по срокам заявок, общий документ у самой ранней, без срока в конце', () => {
  const all = [
    { app: app({ ref: 3, docs: docs('essay') }), uni: uni({ id: 3, next_deadline: null }) },
    { app: app({ ref: 2, docs: docs('passport', 'references') }), uni: uni({ id: 2, next_deadline: '2027-04-15' }) },
    { app: app({ docs: docs('passport') }), uni: uni() },
  ]
  expect(byDeadline(planTasks(all, me(), today), today).map(({ date, tasks }) => [date, tasks.map((task) => task.key)])).toEqual([
    ['2027-03-01', ['doc:passport', 'send:uni:1']],
    ['2027-04-15', ['doc:references:uni:2', 'send:uni:2']],
    [null, ['doc:essay:uni:3', 'send:uni:3']],
  ])
})

test('срок по прошлому году помечен как ожидаемый, пока на этот день нет точного', () => {
  const guess = { app: app({ kind: 'grant', ref: 'gks', docs: docs('passport') } as Partial<Application>), grant: grant({ dates_status: 'estimated' }) }
  const sure = { app: app(), uni: uni({ next_deadline: '2027-02-20' }) }
  const expected = (all: Parameters<typeof planTasks>[0]) => byDeadline(planTasks(all, me(), today), today).map((stage) => stage.expected)
  expect(expected([guess])).toEqual([true])
  expect(expected([guess, sure])).toEqual([false])
})

test('советы: подходящие вузы и гранты, на которые можно успеть, полный грант первым', () => {
  const unis = [
    uni({ id: 1, grant_level: 'partial' }),
    uni({ id: 2, grant_level: 'full', next_deadline: '2027-05-01' }),
    uni({ id: 3, grant_level: 'full', sat_required: 'required', sat_min: 1590 }),
    uni({ id: 4, grant_level: 'full', next_deadline: null }),
    uni({ id: 5, grant_level: 'full', next_deadline: '2026-12-28' }), // за день не подготовиться
    uni({ id: 6, grant_level: 'full', next_deadline: '2027-02-01' }),
  ]
  const grants = [
    grant({ slug: 'closed', closes_on: '2026-12-01' }),
    grant({ slug: 'part', level: 'partial' }),
    grant({ slug: 'later', dates_status: 'estimated', closes_on: '2027-09-30' }),
    grant({ slug: 'soon', closes_on: '2027-01-15' }),
    grant({ slug: 'mine' }),
    grant({ slug: 'master', degree_levels: ['master', 'phd'] }),
    grant({ slug: 'discount', kind: 'discount', dates_status: 'with_admission', closes_on: null }),
  ]
  const found = suggest({ unis, grants, applications: [app({ ref: 6 }), app({ kind: 'grant', ref: 'mine' } as Partial<Application>)], who: me(), today })
  expect(found.unis.map((one) => one.id)).toEqual([2, 1])
  expect(found.grants.map((one) => one.slug)).toEqual(['soon', 'later', 'part'])
})

test('рекомендацию просим за неделю до срока, а если недели нет — к самому сроку', () => {
  expect(askBy('2027-03-01', today)).toBe('2027-02-22')
  expect(askBy('2027-01-02', today)).toBe('2027-01-02')
  expect(askBy(null, today)).toBeNull()
})

test('у казахстанского гранта анкета не на английском: проверяются срок, документы и письмо', () => {
  const empty = me({ achievements: [] }, { lastName: '' })
  const one = app({ kind: 'grant', ref: 'serpin', docs: docs('passport') } as Partial<Application>)
  for (const local of [grant({ country_code: 'KZ' }), grant({ provider: 'kz_state' })]) {
    expect(ids({ grant: local }, empty, one)).toEqual(['todo docs', 'ok deadline'])
    expect(progress({ app: one, grant: local }, [])).toEqual({ done: 4, total: 5 })
    expect(planTasks([{ app: one, grant: local }], empty, today).map((task) => task.key)).toEqual(['doc:passport', 'send:grant:serpin'])
  }
})

// Все выводы агента с такими числами, какие отдаёт check
const DATE = { date: '2027-03-01' }
const SAMPLES: Record<CheckId, Value[]> = {
  deadline: [DATE, 64], deadlineSoon: [DATE, 3], deadlineUnknown: [], grantClosed: [], grantOpens: [DATE, DATE], grantExpected: [DATE], grantWithAdmission: [], grantAlways: [],
  satOk: [1400], satLow: [1300, 1200], satRisk: [1520, 1580, 1400], satMissing: [1300], satMissingRange: [1520, 1580], satMissingAny: [], satSkip: [1400, 1550, 1200],
  ieltsOk: [7, 6.5], ieltsLow: [6.5, 6], ieltsMissing: [6.5], ieltsExpired: [DATE], toeflOk: [95, 90], toeflLow: [90, 80], toeflScale: [90], toeflUnknown: [6.5],
  gpaLow: [4.5, 4.2], gpaMissing: [4.5], moneyShort: [{ usd: 33000 }], moneyDiscount: [{ usd: 33000 }], moneyGrant: [{ usd: 33000 }],
  form: [5], achievements: [2], noAchievements: [], docs: [3], essay: [1],
}

test('каждый вывод агента читается на всех языках: все числа на месте', () => {
  for (const [lang, dict] of Object.entries({ ru, kk, en }) as ['ru' | 'kk' | 'en', typeof ru][])
    for (const [id, values] of Object.entries(SAMPLES) as [CheckId, Value[]][]) {
      const text = checkText({ id, values }, dict, lang)
      expect(text).not.toMatch(/undefined|NaN|object/)
      for (const value of values) if (typeof value === 'number') expect(text).toContain(String(value))
      expect((text.match(/2027/g) ?? []).length).toBe(values.filter((value) => typeof value === 'object' && 'date' in value).length)
      expect(text.includes('$33')).toBe(values.some((value) => typeof value === 'object' && 'usd' in value))
    }
  expect(checkText({ id: 'deadline', values: [DATE, 64] }, ru, 'ru')).toBe('Подать нужно до 1\u00a0марта 2027: осталось 64 дня.')
  expect(checkText({ id: 'deadlineSoon', values: [DATE, 0] }, ru, 'ru')).toBe('Сегодня последний день.')
})
