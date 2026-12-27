import { expect, test } from 'vitest'
import { describe, type Achievement } from './achievement'
import type { Me } from './agent'
import { answerGroups, asText } from './answers'
import { EMPTY_FORM } from './form'

const who = (achievements: Achievement[] = [], over: Partial<Me['me']> = {}, form = {}): Me => ({
  me: { sat: 1350, ielts: 6.5, budget: 9000, unt: 118, gpa: 4.8, achievements, ...over },
  form: { ...EMPTY_FORM, lastName: 'Akhmetova', firstName: 'Aliya', born: '2009-05-17', ieltsDate: '2026-03-12', graduation: '2027', exams: 'HSK 4, TOEFL 95', ...form },
  essays: {},
})
const honor = (text: string, level: Achievement['level']): Achievement => ({ text, en: text, kind: 'honor', level })
const activity = (text: string): Achievement => ({ text, en: text, kind: 'activity', level: null })
const group = (me: Me, id: string, system: string | null = 'direct') => answerGroups(me, system).find((one) => one.id === id)!

test('личные данные и учёба готовы к вставке, пустое не показывается', () => {
  expect(group(who(), 'personal').answers.map(({ label, text }) => `${label}: ${text}`)).toEqual([
    'Last name: Akhmetova',
    'First name: Aliya',
    'Date of birth: 17 May 2009',
    'Citizenship: Kazakhstan',
  ])
  expect(group(who(), 'education').answers.map(({ label, text }) => `${label}: ${text}`)).toEqual([
    'Graduation year: 2027',
    'GPA: 4.8 out of 5.0',
    'Unified National Test, Kazakhstan: 118 out of 140',
  ])
})

test('экзамены: дата IELTS рядом с баллом, бюджет вузу не пишем', () => {
  const texts = group(who(), 'exams').answers.map(({ label, text }) => `${label}: ${text}`)
  expect(texts).toEqual(['SAT: 1350', 'IELTS Academic: 6.5, 12 March 2026', 'Other exams: HSK 4, TOEFL 95'])
  expect(JSON.stringify(answerGroups(who(), 'direct'))).not.toContain('9000')
})

test('награды идут от международных к школьным, у Common App их пять до 100 знаков', () => {
  const honors = [honor('school', 'school'), honor('none', null), honor('world', 'international'), honor('region', 'regional'), honor('country', 'national'), honor('x'.repeat(101), 'school')]
  const common = group(who(honors), 'honors', 'common_app')
  expect(common.answers.map((one) => one.text.slice(0, 7))).toEqual(['world', 'country', 'region', 'school', 'xxxxxxx'])
  expect(common.answers.every((one) => one.max === 100)).toBe(true)
  expect(common.more).toBe(1)
  const direct = group(who(honors), 'honors')
  expect([direct.answers.length, direct.more, direct.answers[0].max]).toEqual([6, 0, undefined])
})

test('занятия: у Common App десять до 150 знаков', () => {
  const common = group(who(Array.from({ length: 12 }, (_, n) => activity(`club ${n}`))), 'activities', 'common_app')
  expect([common.answers.length, common.more, common.answers[0].max, common.answers[0].text]).toEqual([10, 2, 150, 'club 0'])
})

test('достижение без перевода не попадает в ответы, но считается', () => {
  const honors = group(who([describe('2 место на конкурсе «Жас ғалым»'), describe('Грамота')]), 'honors')
  expect(honors.answers.map((one) => one.text)).toEqual(['Certificate of merit'])
  expect(honors.untranslated).toBe(1)
})

test('целый средний балл пишется с десятыми, как в аттестате', () => {
  expect(asText(answerGroups(who([], { gpa: 5 }), 'direct'))).toContain('GPA: 5.0 out of 5.0')
})

test('пустые группы не показываются', () => {
  const empty: Me = { me: { sat: null, ielts: null, budget: null, unt: null, gpa: null, achievements: [] }, form: { ...EMPTY_FORM, citizenship: '' }, essays: {} }
  expect(answerGroups(empty, null)).toEqual([])
})

test('всё сразу одним текстом', () => {
  expect(asText(answerGroups(who([honor('Winner', 'national'), activity('Chess club')], { unt: null, gpa: null, sat: null }, { exams: '', graduation: '' }), 'direct'))).toBe(
    ['Last name: Akhmetova', 'First name: Aliya', 'Date of birth: 17 May 2009', 'Citizenship: Kazakhstan', '', 'IELTS Academic: 6.5, 12 March 2026', '', 'Honors:', '- Winner (national)', '', 'Activities:', '- Chess club'].join('\n'),
  )
})
