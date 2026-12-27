import { expect, test } from 'vitest'
import type { UniversityCard } from '../api/client'
import { essayNotes, essayParts, length } from './essay'

const uni = (id: number, name_en: string, short_name: string, application_system: string) =>
  ({ id, name_en, short_name, application_system }) as UniversityCard
const mit = uni(1, 'Massachusetts Institute of Technology', 'MIT', 'direct')
const asu = uni(9, 'Arizona State University', 'ASU', 'common_app')
const ucl = uni(6, 'University College London', 'UCL', 'ucas')
const hku = uni(8, 'The University of Hong Kong', 'HKU', 'direct')
const unis = [mit, asu, ucl, hku]
const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ')
const notes = (of: UniversityCard, essays: Record<string, string>) => essayNotes(essayParts({ uni: of }), essays, unis, of)

test('у каждой системы свои лимиты и свой ключ', () => {
  expect(essayParts({ uni: asu })).toEqual([{ key: 'common_app', unit: 'words', min: 250, max: 650 }])
  expect(essayParts({ uni: ucl }).map((part) => [part.key, part.unit, part.min])).toEqual([
    ['ucas:1', 'chars', 350],
    ['ucas:2', 'chars', 350],
    ['ucas:3', 'chars', 350],
  ])
  expect(essayParts({ uni: mit })).toEqual([{ key: 'uni:1', unit: 'words', min: null, max: null }])
  expect(essayParts({ grant: { slug: 'gks' } })).toEqual([{ key: 'grant:gks', unit: 'words', min: null, max: null }])
})

test('пустое эссе не ругаем, длину считаем в словах или знаках', () => {
  expect(notes(asu, {})).toEqual([])
  expect(notes(asu, { common_app: '   ' })).toEqual([])
  expect(length(' one  two\nthree ', 'words')).toBe(3)
  expect(length('one two', 'chars')).toBe(7)
  expect(notes(asu, { common_app: words(200) })).toEqual([{ key: 'common_app', id: 'short', values: [50] }])
  expect(notes(asu, { common_app: words(660) })).toEqual([{ key: 'common_app', id: 'long', values: [10] }])
  expect(notes(asu, { common_app: words(650) })).toEqual([])
})

test('у UCAS считается и общий лимит трёх ответов', () => {
  const essays = { 'ucas:1': 'a'.repeat(2000), 'ucas:2': 'a'.repeat(1500), 'ucas:3': 'a'.repeat(600) }
  expect(notes(ucl, essays)).toEqual([{ key: 'ucas:3', id: 'total', values: [100] }])
  expect(notes(ucl, { 'ucas:1': 'a'.repeat(300) })).toEqual([{ key: 'ucas:1', id: 'short', values: [50] }])
})

test('чужой вуз, пустые места шаблона и кириллица', () => {
  expect(notes(mit, { 'uni:1': 'I want to study at University of Hong Kong because MIT is far' })).toEqual([{ key: 'uni:1', id: 'names', values: ['The University of Hong Kong'] }])
  expect(notes(mit, { 'uni:1': 'Dear [university name], I am writing' })).toEqual([{ key: 'uni:1', id: 'placeholder', values: ['[university name]'] }])
  expect(notes(mit, { 'uni:1': 'I love физику' })).toEqual([{ key: 'uni:1', id: 'cyrillic', values: ['физику'] }])
  expect(notes(mit, { 'uni:1': 'I will commit and submit' })).toEqual([]) // MIT внутри слова не считается
})

test('письмо на грант бывает и на русском, и вузы в нём называть можно', () => {
  for (const text of ['I chose UCL and MIT', 'Я хочу учиться в KAIST'])
    expect(essayNotes(essayParts({ grant: { slug: 'gks' } }), { 'grant:gks': text }, unis)).toEqual([])
})

test('общее эссе уходит во все вузы системы: нельзя назвать даже этот', () => {
  expect(notes(asu, { common_app: `${words(300)} Arizona State University` })).toEqual([{ key: 'common_app', id: 'names', values: ['Arizona State University'] }])
  expect(notes(ucl, { 'ucas:1': `${'a'.repeat(400)} UCL` })).toEqual([{ key: 'ucas:1', id: 'names', values: ['University College London'] }])
})
