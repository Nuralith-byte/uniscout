import type { Grant, UniversityCard } from '../api/client'
import { local, type Lang } from '../i18n'
import type { Dict } from '../i18n/ru'
import { isSame, type Application, type Doc } from './applications'
import { grantTiming } from './deadlines'
import { essayNotes, essayParts, essays } from './essay'
import { gaps } from './fit'
import { form, formProblems, type Form } from './form'
import { daysLeft, isDate, isoDate, money, shiftDate, shortDate } from './format'
import { profile, type Profile } from './profile'
import { useStore } from './store'

/** Агент сравнивает заявку с правилами. Он не считает шансы и ничего не отправляет: см. docs/13-agent.md. */
export interface Me {
  me: Profile
  form: Form
  essays: Record<string, string>
}
export interface Case {
  app: Application
  uni?: UniversityCard
  grant?: Grant
}

/** Рассказал ли человек о себе хоть что-то: баллы, бюджет, экзамены или достижения. */
export const isKnown = ({ me, form }: Me) =>
  [me.sat, me.ielts, me.unt, me.gpa, me.budget].some((score) => score !== null) || me.achievements.length > 0 || !!form.exams.trim()

/** Всё, что человек рассказал о себе. */
export const useMe = (): Me => ({ me: useStore(profile), form: useStore(form), essays: useStore(essays) })

export const caseTitle = ({ uni, grant }: Pick<Case, 'uni' | 'grant'>, lang: Lang) =>
  uni ? local(uni, 'name', lang) : grant ? local(grant, 'title', lang) : ''
/** Страница, где заявку готовят к отправке. */
export const casePath = ({ uni, grant }: Pick<Case, 'uni' | 'grant'>) => (uni ? `/agent/u/${uni.slug}` : `/agent/grants/${grant?.slug}`)

/** Анкету на грант внутри Казахстана заполняют не на английском: ответы и перевод достижений там ни к чему. */
export const inEnglish = ({ grant }: Pick<Case, 'grant'>) => grant?.country_code !== 'KZ' && grant?.provider !== 'kz_state'

/** stop — с этим не примут, todo — надо доделать, risk — подумай, ok — в порядке. */
export const WEIGHTS = ['stop', 'todo', 'risk', 'ok'] as const
export type Weight = (typeof WEIGHTS)[number]

/** Дата и деньги отдаются как есть: на язык сайта их переводит страница. */
export type Value = number | { date: string } | { usd: number }
export type CheckId =
  | 'deadline' | 'deadlineSoon' | 'deadlineUnknown'
  | 'grantClosed' | 'grantOpens' | 'grantExpected' | 'grantWithAdmission' | 'grantAlways'
  | 'satOk' | 'satLow' | 'satRisk' | 'satMissing' | 'satMissingRange' | 'satMissingAny' | 'satSkip'
  | 'ieltsOk' | 'ieltsLow' | 'ieltsMissing' | 'ieltsExpired'
  | 'toeflOk' | 'toeflLow' | 'toeflScale' | 'toeflUnknown'
  | 'gpaLow' | 'gpaMissing' | 'moneyShort' | 'moneyDiscount' | 'moneyGrant'
  | 'form' | 'achievements' | 'noAchievements' | 'docs' | 'essay'
export interface Check {
  id: CheckId
  weight: Weight
  values: Value[]
}

/** Вывод агента словами. Баллы идут числами, даты и деньги — как принято в языке. */
export function checkText({ id, values }: Pick<Check, 'id' | 'values'>, t: Dict, lang: Lang): string {
  const text: string | ((...values: never[]) => string) = t.agent.checks[id]
  if (typeof text === 'string') return text
  const shown = values.map((value) => (typeof value === 'number' ? value : 'date' in value ? shortDate(value.date, lang) : money(value.usd, 'USD', lang)))
  return text(...(shown as never[]))
}

const SOON = 7 // за неделю до срока пора торопиться
const LOW_TOEFL_SCALE = 6 // с 2026 года TOEFL ставит баллы от 1 до 6, а вузы ещё пишут от 0 до 120

/** Последний день подачи, если он известен. */
export function deadlineOf({ uni, grant }: Pick<Case, 'uni' | 'grant'>, today = new Date()): string | null {
  if (uni) return uni.next_deadline
  const timing = grant && grantTiming(grant, today)
  return timing && 'date' in timing ? timing.date : null
}

function checkTime(one: Case, today: Date): Check {
  const date = deadlineOf(one, today)
  const timing = one.grant && grantTiming(one.grant, today)
  if (timing?.state === 'closed') return { id: 'grantClosed', weight: 'stop', values: [] }
  if (timing?.state === 'withAdmission') return { id: 'grantWithAdmission', weight: 'ok', values: [] }
  if (timing?.state === 'always') return { id: 'grantAlways', weight: 'ok', values: [] }
  if (!date) return { id: 'deadlineUnknown', weight: 'todo', values: [] }
  if (timing?.state === 'expected') return { id: 'grantExpected', weight: 'risk', values: [{ date }] }
  if (timing?.state === 'opens') return { id: 'grantOpens', weight: 'ok', values: [{ date: timing.opens! }, { date }] }
  const left = daysLeft(date, today)
  return left <= SOON ? { id: 'deadlineSoon', weight: 'risk', values: [{ date }, left] } : { id: 'deadline', weight: 'ok', values: [{ date }, left] }
}

function checkSat(uni: UniversityCard, sat: number | null): Check[] {
  const { sat_required: rule, sat_min: min, sat_p25: low, sat_p75: high } = uni
  const range = low !== null && high !== null ? [low, high] : null
  if (rule === 'not_used') return []
  if (rule === 'optional') return sat !== null && range && sat < range[0] ? [{ id: 'satSkip', weight: 'ok', values: [...range, sat] }] : []
  if (sat === null) {
    if (min !== null) return [{ id: 'satMissing', weight: 'stop', values: [min] }]
    if (range) return [{ id: 'satMissingRange', weight: 'stop', values: range }]
    return rule === 'required' ? [{ id: 'satMissingAny', weight: 'stop', values: [] }] : []
  }
  if (min !== null && sat < min) return [{ id: 'satLow', weight: 'stop', values: [min, sat] }]
  if (range && sat < range[0]) return [{ id: 'satRisk', weight: 'risk', values: [...range, sat] }]
  return min !== null || range || rule === 'required' ? [{ id: 'satOk', weight: 'ok', values: [sat] }] : []
}

function checkEnglish(uni: UniversityCard, { me, form }: Me): Check[] {
  const { ielts_min: need, toefl_ibt_min: toeflNeed } = uni
  if (need === null) return []
  if (me.ielts !== null && me.ielts >= need) {
    // Сертификат действует два года и должен дожить до срока подачи
    const until = isDate(form.ieltsDate) ? `${Number(form.ieltsDate.slice(0, 4)) + 2}${form.ieltsDate.slice(4)}` : null
    if (until && uni.next_deadline && until < uni.next_deadline) return [{ id: 'ieltsExpired', weight: 'stop', values: [{ date: until }] }]
    return [{ id: 'ieltsOk', weight: 'ok', values: [me.ielts, need] }]
  }
  const toefl = Number(form.exams.match(/toefl\D{0,12}(\d+(?:\.\d)?)/i)?.[1] ?? NaN)
  if (!Number.isNaN(toefl)) {
    if (toeflNeed === null) return [{ id: 'toeflUnknown', weight: 'risk', values: [need] }]
    if (toefl <= LOW_TOEFL_SCALE) return [{ id: 'toeflScale', weight: 'todo', values: [toeflNeed] }]
    if (toefl >= toeflNeed) return [{ id: 'toeflOk', weight: 'ok', values: [toefl, toeflNeed] }]
    if (me.ielts === null) return [{ id: 'toeflLow', weight: 'stop', values: [toeflNeed, toefl] }]
  }
  return me.ielts === null ? [{ id: 'ieltsMissing', weight: 'stop', values: [need] }] : [{ id: 'ieltsLow', weight: 'stop', values: [need, me.ielts] }]
}

function checkMoney(uni: UniversityCard, budget: number | null): Check[] {
  if (budget === null || uni.tuition_usd === null || uni.tuition_usd <= budget) return []
  const id = uni.grant_level === 'full' ? 'moneyGrant' : uni.grant_level ? 'moneyDiscount' : 'moneyShort'
  return [{ id, weight: 'risk', values: [{ usd: uni.tuition_usd }] }]
}

export function check(from: Case & { who: Me; today?: Date; unis?: UniversityCard[] }): Check[] {
  const { app, uni, who, today = new Date(), unis } = from
  const { me, form } = who
  const found = [checkTime(from, today)]
  const todo = (id: CheckId, count: number) => count > 0 && found.push({ id, weight: 'todo', values: [count] })
  if (uni) {
    found.push(...checkSat(uni, me.sat), ...checkEnglish(uni, who), ...checkMoney(uni, me.budget))
    if (uni.gpa_min !== null) {
      if (me.gpa === null) found.push({ id: 'gpaMissing', weight: 'todo', values: [uni.gpa_min] })
      else if (me.gpa < uni.gpa_min) found.push({ id: 'gpaLow', weight: 'stop', values: [uni.gpa_min, me.gpa] })
    }
  }
  if (inEnglish(from)) {
    todo('form', formProblems(form, me, today).length)
    todo('achievements', me.achievements.filter((one) => !one.en.trim()).length)
    if (me.achievements.length === 0) found.push({ id: 'noAchievements', weight: 'risk', values: [] })
  }
  todo('docs', app.docs.filter((doc) => !doc.done).length)
  todo('essay', essayNotes(essayParts(from), who.essays, unis, uni).length)
  return found.sort((a, b) => WEIGHTS.indexOf(a.weight) - WEIGHTS.indexOf(b.weight))
}

/** Сколько подготовлено: документы, анкета и достижения. Баллы сюда не входят: их одной галочкой не поправить. */
export function progress(one: Case, checks: Check[]): { done: number; total: number } {
  const { docs } = one.app
  const answers = inEnglish(one) ? 2 : 0
  const left = checks.filter(({ id }) => ['form', 'achievements', 'noAchievements'].includes(id)).length
  return { done: docs.filter((doc) => doc.done).length + answers - left, total: docs.length + answers }
}

/** За сколько дней до срока начинать. Почему столько — docs/13-agent.md. */
const LEAD: Record<string, number> = { passport: 30, references: 30, sat: 30, ielts: 21, english: 21, transcript: 14, essay: 14, send: 3 }
const LEAD_OTHER = 7

export interface Task {
  key: string // passport один на все заявки, а письмо у каждой своё
  kind: 'doc' | 'sat' | 'ielts' | 'form' | 'achievements' | 'send'
  doc?: Doc
  need?: number // какой балл нужен
  due: string | null
  apps: Case[]
}

/** Дела к одному дню: «К 6 января». */
export interface Stage {
  date: string | null
  expected: boolean // дата по прошлому году, новую ещё не объявили
  tasks: Task[]
}

/** План по срокам заявок. Дело, общее для нескольких заявок, стоит у самой ранней. */
export function byDeadline(tasks: Task[], today = new Date()): Stage[] {
  const stages = new Map<string, Stage>()
  for (const task of tasks) {
    const dated = task.apps.map((one) => ({ date: deadlineOf(one, today), expected: !!one.grant && grantTiming(one.grant, today).state === 'expected' }))
    const date = dated.map((one) => one.date).filter((day) => day !== null).sort()[0] ?? null
    const stage = stages.get(date ?? '') ?? { date, expected: true, tasks: [] }
    stage.tasks.push(task)
    if (dated.some((one) => one.date === date && !one.expected)) stage.expected = false
    stages.set(date ?? '', stage)
  }
  return [...stages.values()].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
}

/** Длинный план сначала короткий. Одно-два дела не прячем: кнопка «Показать все» займёт столько же места. */
export const firstTasks = <T>(tasks: T[]) => (tasks.length > 8 ? tasks.slice(0, 6) : tasks)

const SHARED = ['passport', 'transcript', 'english']
const ORDER = ['sat', 'ielts', 'doc', 'form', 'achievements', 'send']

export function planTasks(all: Case[], who: Me, today = new Date()): Task[] {
  const now = isoDate(today)
  const tasks = new Map<string, Task>()
  for (const one of all) {
    if (one.app.status !== 'preparing') continue
    const checks = check({ ...one, who, today })
    if (checks.some(({ id }) => id === 'grantClosed')) continue
    const deadline = deadlineOf(one, today)
    const name = `${one.app.kind}:${one.app.ref}`
    const add = (key: string, kind: Task['kind'], lead: string, more: Pick<Task, 'doc' | 'need'> = {}) => {
      const early = deadline && shiftDate(deadline, -(LEAD[lead] ?? LEAD_OTHER))
      const due = early && early < now ? now : early
      const known = tasks.get(key)
      if (!known) {
        tasks.set(key, { key, kind, due, apps: [one], ...more })
        return
      }
      known.apps.push(one)
      if (due && (!known.due || due < known.due)) known.due = due
      if (more.need) known.need = Math.max(known.need ?? 0, more.need)
    }

    const exam = checks.find(({ id }) => ['ieltsMissing', 'ieltsLow', 'ieltsExpired', 'toeflLow'].includes(id))
    if (exam) add('ielts', 'ielts', 'ielts', { need: one.uni!.ielts_min! })
    const sat = checks.find(({ id }) => ['satMissing', 'satLow', 'satMissingRange', 'satMissingAny'].includes(id))
    if (sat) add('sat', 'sat', 'sat', { need: one.uni!.sat_min ?? one.uni!.sat_p25 ?? undefined })
    for (const doc of one.app.docs) {
      if (doc.done || (doc.id === 'english' && exam)) continue
      const essay = essayParts(one)[0].key.replace(/^ucas:1$/, 'ucas')
      const key = SHARED.includes(doc.id) ? doc.id : doc.id === 'essay' ? `essay:${essay}` : `${doc.id}:${name}`
      add(`doc:${key}`, 'doc', doc.id, { doc })
    }
    if (checks.some(({ id }) => id === 'form')) add('form', 'form', 'form')
    if (checks.some(({ id }) => id === 'achievements' || id === 'noAchievements')) add('achievements', 'achievements', 'achievements')
    add(`send:${name}`, 'send', 'send')
  }
  const late = (task: Task) => task.due ?? '9999'
  return [...tasks.values()].sort((a, b) => late(a).localeCompare(late(b)) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
}

/** К какому дню просить у учителя рекомендацию: за неделю до срока, если эта неделя ещё есть. */
export function askBy(deadline: string | null, today = new Date()): string | null {
  const early = deadline && shiftDate(deadline, -LEAD_OTHER)
  return early && early > isoDate(today) ? early : deadline
}

const LEVELS = ['full', 'tuition', 'partial']
const byLevel = (a: { grant_level?: string | null; level?: string | null }) => {
  const place = LEVELS.indexOf(a.grant_level ?? a.level ?? '')
  return place < 0 ? LEVELS.length : place
}

/** Куда ещё податься: подходит по баллам, до срока хотя бы неделя, полные гранты первыми. */
export function suggest(from: { unis: UniversityCard[]; grants: Grant[]; applications: Application[]; who: Me; today?: Date }) {
  const { unis, grants, applications, who, today = new Date() } = from
  const isNew = (kind: 'uni' | 'grant', ref: number | string) => !applications.some((app) => isSame(app, { kind, ref } as Application))
  const inTime = (date: string | null) => date !== null && daysLeft(date, today) >= SOON
  const byDate = (a: string | null, b: string | null) => (a ?? '9999').localeCompare(b ?? '9999')
  return {
    unis: unis
      .filter((uni) => isNew('uni', uni.id) && inTime(uni.next_deadline) && gaps(uni, who.me).length === 0)
      .sort((a, b) => byLevel(a) - byLevel(b) || byDate(a.next_deadline, b.next_deadline)),
    // Скидки, которые дают вместе с поступлением, отдельной заявки не требуют
    grants: grants
      .filter((grant) => grant.kind === 'grant' && grant.level && isNew('grant', grant.slug) && grant.degree_levels?.includes('bachelor') && inTime(deadlineOf({ grant }, today)))
      .sort((a, b) => byLevel(a) - byLevel(b) || byDate(deadlineOf({ grant: a }, today), deadlineOf({ grant: b }, today))),
  }
}
