import { isDate, isoDate } from './format'
import type { Profile } from './profile'
import { createStore } from './store'

/** Анкета: то, что спрашивает почти каждый вуз. Лежит только в браузере.
 * Номер паспорта и ИИН сюда не добавляй: ими могут воспользоваться мошенники, а вписать их на сайте вуза — минута. */
export const FIELDS = [
  'lastName', 'firstName', 'born', 'citizenship', 'email', 'phone', 'address', 'school', 'graduation', 'major', 'ieltsDate', 'exams',
] as const
export type Field = (typeof FIELDS)[number]
export type Form = Record<Field, string>

export const LONGEST = 300
const LATIN: Field[] = ['lastName', 'firstName', 'citizenship', 'address', 'school', 'major']

export const EMPTY_FORM: Form = {
  lastName: '', firstName: '', born: '', citizenship: 'Kazakhstan', email: '', phone: '', address: '', school: '', graduation: '', major: '', ieltsDate: '', exams: '',
}

export const form = createStore('uniscout.form', (raw): Form => {
  const saved = (raw ?? {}) as Record<string, unknown>
  const entries = FIELDS.map((field) => {
    const value = saved[field]
    return [field, typeof value === 'string' && value.length <= LONGEST ? value : EMPTY_FORM[field]]
  })
  return Object.fromEntries(entries)
})

export interface FormProblem {
  field: Field
  kind: 'empty' | 'cyrillic' | 'invalid'
}

export function formProblems(from: Form, me: Pick<Profile, 'ielts'>, today = new Date()): FormProblem[] {
  const year = today.getFullYear()
  const isValid: Partial<Record<Field, (value: string) => boolean>> = {
    born: (value) => isDate(value) && Number(value.slice(0, 4)) >= year - 80 && Number(value.slice(0, 4)) <= year - 12,
    email: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    phone: (value) => /^\d{10,15}$/.test(value.replace(/\D/g, '')),
    graduation: (value) => /^(19|20)\d\d$/.test(value),
    ieltsDate: (value) => isDate(value) && value <= isoDate(today),
  }
  return FIELDS.flatMap((field): FormProblem[] => {
    const value = from[field].trim()
    if (!value) return field === 'exams' || (field === 'ieltsDate' && me.ielts === null) ? [] : [{ field, kind: 'empty' }]
    if (LATIN.includes(field) && /\p{Script=Cyrillic}/u.test(value)) return [{ field, kind: 'cyrillic' }]
    return isValid[field]?.(value) === false ? [{ field, kind: 'invalid' }] : []
  })
}
