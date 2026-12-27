import { expect, test } from 'vitest'
import { EMPTY_FORM, formProblems, type Form } from './form'

const today = new Date(2026, 11, 27)
const full: Form = {
  lastName: 'Akhmetova', firstName: 'Aliya', born: '2009-05-17', citizenship: 'Kazakhstan', email: 'aliya@example.com',
  phone: '+7 701 123 45 67', address: '12 Abay Avenue, Almaty', school: 'School No. 25, Almaty', graduation: '2027',
  major: 'Computer Science', ieltsDate: '2026-03-12', exams: '',
}
const problems = (over: Partial<Form>, ielts: number | null = 6.5) => formProblems({ ...full, ...over }, { ielts }, today)

test('заполненная анкета проходит без замечаний', () => {
  expect(problems({})).toEqual([])
})

test('пустая анкета перечисляет всё, что надо заполнить', () => {
  expect(formProblems(EMPTY_FORM, { ielts: null }, today).map((one) => one.field)).toEqual([
    'lastName', 'firstName', 'born', 'email', 'phone', 'address', 'school', 'graduation', 'major',
  ])
})

test('кириллица там, где вуз ждёт латиницу', () => {
  expect(problems({ lastName: 'Ахметова', school: 'Школа №25' })).toEqual([
    { field: 'lastName', kind: 'cyrillic' },
    { field: 'school', kind: 'cyrillic' },
  ])
})

test('ошибки в датах, почте и телефоне', () => {
  const invalid = (over: Partial<Form>) => problems(over).map((one) => `${one.field} ${one.kind}`)
  expect(invalid({ email: 'aliya@' })).toEqual(['email invalid'])
  expect(invalid({ phone: '701 12' })).toEqual(['phone invalid'])
  expect(invalid({ born: '2009-02-31' })).toEqual(['born invalid'])
  expect(invalid({ born: '2020-01-01' })).toEqual(['born invalid']) // опечатка в годе: 6 лет
  expect(invalid({ graduation: '27' })).toEqual(['graduation invalid'])
  expect(invalid({ ieltsDate: '2027-03-12' })).toEqual(['ieltsDate invalid']) // ещё не сдан
})

test('дату IELTS спрашиваем только у тех, кто его сдал', () => {
  expect(problems({ ieltsDate: '' }, 6.5)).toEqual([{ field: 'ieltsDate', kind: 'empty' }])
  expect(problems({ ieltsDate: '' }, null)).toEqual([])
})
