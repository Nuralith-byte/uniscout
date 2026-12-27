import { LEVELS, type Achievement } from './achievement'
import type { Me } from './agent'
import { fullDate, isDate } from './format'

/** Ответы для анкеты вуза на английском: человек копирует их в поля сайта сам. */
export interface Answer {
  id: string // название поля на языке сайта берётся по id
  label: string // как это поле обычно называется в анкете
  text: string
  max?: number // лимит знаков
  level?: Achievement['level']
}
export interface AnswerGroup {
  id: 'personal' | 'education' | 'exams' | 'honors' | 'activities'
  answers: Answer[]
  more: number // сколько не влезло в анкету
  untranslated: number // сколько достижений ещё без английского текста
}

/** Лимиты Common App и откуда они взяты — docs/13-agent.md. */
const COMMON_APP = { honors: { count: 5, max: 100 }, activities: { count: 10, max: 150 } }

const day = (iso: string) => (isDate(iso) ? fullDate(iso, 'en').replace(/\s/g, ' ') : '')
const place = (one: Achievement) => (one.level ? LEVELS.indexOf(one.level) : -1)

export function answerGroups({ me, form }: Me, system: string | null): AnswerGroup[] {
  const fields = (id: AnswerGroup['id'], rows: [id: string, label: string, text: string][]): AnswerGroup => ({
    id,
    answers: rows.filter(([, , text]) => text.trim()).map(([field, label, text]) => ({ id: field, label, text: text.trim() })),
    more: 0,
    untranslated: 0,
  })
  const achievements = (id: 'honors' | 'activities', kind: Achievement['kind'], label: string): AnswerGroup => {
    const all = me.achievements.filter((one) => one.kind === kind)
    const ready = all.filter((one) => one.en.trim())
    if (kind === 'honor') ready.sort((a, b) => place(b) - place(a))
    const limit = system === 'common_app' ? COMMON_APP[id] : null
    return {
      id,
      answers: ready.slice(0, limit?.count).map((one) => ({ id: kind, label, text: one.en.trim(), max: limit?.max, level: one.level })),
      more: limit ? Math.max(0, ready.length - limit.count) : 0,
      untranslated: all.length - ready.length,
    }
  }
  return [
    fields('personal', [
      ['lastName', 'Last name', form.lastName],
      ['firstName', 'First name', form.firstName],
      ['born', 'Date of birth', day(form.born)],
      ['citizenship', 'Citizenship', form.citizenship],
      ['email', 'Email', form.email],
      ['phone', 'Phone', form.phone],
      ['address', 'Address', form.address],
    ]),
    fields('education', [
      ['school', 'School', form.school],
      ['graduation', 'Graduation year', form.graduation],
      ['major', 'Intended major', form.major],
      ['gpa', 'GPA', me.gpa === null ? '' : `${me.gpa.toFixed(1)} out of 5.0`],
      ['unt', 'Unified National Test, Kazakhstan', me.unt === null ? '' : `${me.unt} out of 140`],
    ]),
    fields('exams', [
      ['sat', 'SAT', me.sat === null ? '' : String(me.sat)],
      ['ielts', 'IELTS Academic', me.ielts === null ? '' : [me.ielts.toFixed(1), day(form.ieltsDate)].filter(Boolean).join(', ')],
      ['exams', 'Other exams', form.exams],
    ]),
    achievements('honors', 'honor', 'Honor'),
    achievements('activities', 'activity', 'Activity'),
  ].filter((group) => group.answers.length > 0 || group.untranslated > 0)
}

/** Всё одним текстом: для письма вузу или заметок. */
export const asText = (groups: AnswerGroup[]): string =>
  groups
    .filter((group) => group.answers.length)
    .map(({ id, answers }) => {
      if (id !== 'honors' && id !== 'activities') return answers.map(({ label, text }) => `${label}: ${text}`).join('\n')
      const rows = answers.map(({ text, level }) => `- ${text}${level ? ` (${level})` : ''}`)
      return [id === 'honors' ? 'Honors:' : 'Activities:', ...rows].join('\n')
    })
    .join('\n\n')
