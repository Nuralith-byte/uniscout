import { expect, test } from 'vitest'
import { understand } from '../lib/understand'
import { guessLang, local, localLines } from './index'
import { en } from './en'
import { kk } from './kk'
import { ru } from './ru'

type Tree = { [key: string]: unknown }
/** Все строки словаря: путь → текст. Функции вызываются с примером, чтобы увидеть готовую фразу. */
function texts(tree: Tree, path = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const here = `${path}.${key}`
    if (typeof value === 'function') return [[here, String(value('5', '7', true))] as [string, string]]
    return typeof value === 'string' ? [[here, value] as [string, string]] : texts(value as Tree, here)
  })
}

test('во всех языках одни и те же строки, и ни одна не пустая', () => {
  const keys = texts(ru).map(([key]) => key)
  for (const dict of [kk, en]) expect(texts(dict).map(([key]) => key)).toEqual(keys)
  for (const dict of [ru, kk, en]) expect(texts(dict).filter(([, text]) => !text.trim())).toEqual([])
})

test('длинные фразы действительно переведены', () => {
  const russian = new Set(texts(ru).map(([, text]) => text).filter((text) => text.length > 14))
  for (const dict of [kk, en]) expect(texts(dict).filter(([, text]) => russian.has(text))).toEqual([])
  expect(texts(en).filter(([, text]) => /[а-яё]/i.test(text))).toEqual([])
})

test('русские числа склоняются', () => {
  expect([1, 2, 5, 11, 21, 104].map(ru.catalog.total)).toEqual([
    '1 университет', '2 университета', '5 университетов', '11 университетов', '21 университет', '104 университета',
  ])
  expect(ru.common.daysLeft(1)).toBe('остался 1 день')
  expect(ru.common.daysLeft(0)).toBe('сегодня последний день')
  // Сервер живёт по Гринвичу и ночью ещё присылает вчерашнюю дату: «осталось -1 дней» писать нельзя
  expect([ru, kk, en].map((dict) => dict.common.daysLeft(-1))).toEqual(['срок прошёл', 'мерзімі өтті', 'deadline passed'])
})

test('казахские даты получают правильное окончание', () => {
  expect(kk.common.until('6\u00a0қаңтар')).toBe('6\u00a0қаңтарға дейін')
  expect(kk.common.until('20\u00a0шілде')).toBe('20\u00a0шілдеге дейін')
  expect(kk.common.until('9\u00a0қыркүйек')).toBe('9\u00a0қыркүйекке дейін')
  expect(kk.grants.opens('10\u00a0қаңтар')).toBe('10\u00a0қаңтардан басталады')
  expect(kk.grants.opens('5\u00a0ақпан')).toBe('5\u00a0ақпаннан басталады')
})

test('язык при первом заходе: казахский или русский, что в браузере выше, иначе английский', () => {
  expect(guessLang(['en-US', 'ru-RU'])).toBe('ru')
  expect(guessLang(['ru', 'ru-KZ', 'en-US', 'kk'])).toBe('ru')
  expect(guessLang(['kk-KZ', 'ru', 'en'])).toBe('kk')
  expect(guessLang(['en-GB'])).toBe('en')
  expect(guessLang(['fr'])).toBe('ru')
  expect(guessLang([])).toBe('ru')
})

test('если перевода нет, показываем ближайший понятный', () => {
  const uni = { name_ru: 'Университет Торонто', name_kk: null, name_en: 'University of Toronto' }
  expect(local(uni, 'name', 'kk')).toBe('Университет Торонто')
  expect(local(uni, 'name', 'en')).toBe('University of Toronto')
  expect(local({ name_ru: null, name_kk: null, name_en: 'KAIST' }, 'name', 'ru')).toBe('KAIST')
  expect(local({ who_ru: null, who_kk: null, who_en: null }, 'who', 'ru')).toBe('')
})

test('число из таблицы не разрывается между строками', () => {
  const row = { text_ru: 'платят 2 300–3 400 € за семестр, выделили 75 371 грант в 2026 году, 12 мест' }
  expect(local(row, 'text', 'ru')).toBe('платят 2\u00a0300–3\u00a0400\u00a0€ за семестр, выделили 75\u00a0371 грант в 2026 году, 12 мест')
})

test('каждый пункт из таблицы с новой строки, пустые строки пропускаются', () => {
  const row = { who_ru: 'Младше 25 лет\n\nЕсть аттестат\n', who_kk: null, who_en: null }
  expect(localLines(row, 'who', 'kk')).toEqual(['Младше 25 лет', 'Есть аттестат'])
  expect(localLines({ who_ru: null, who_kk: null, who_en: null }, 'who', 'ru')).toEqual([])
})

test('пример рассказа агент понимает целиком на всех языках', () => {
  for (const dict of [ru, kk, en]) {
    const { scores, ieltsDate, achievements, skipped } = understand(dict.agent.storyExample)
    expect(scores).toEqual({ sat: 1350, ielts: 6.5, gpa: 4.8 })
    expect([ieltsDate, achievements.length, skipped]).toEqual(['2026-03-12', 2, []])
    expect(achievements.filter((one) => !one.en)).toEqual([])
  }
})
