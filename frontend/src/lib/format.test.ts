import { expect, test } from 'vitest'
import { dayMonth, daysLeft, fullDate, money, shortDate } from './format'

const NBSP = '\u00a0'

test('дни до дедлайна считаются по календарю, а не по часам', () => {
  expect(daysLeft('2027-01-06', new Date(2026, 11, 27, 23, 59))).toBe(10)
  expect(daysLeft('2026-12-27', new Date(2026, 11, 27, 0, 1))).toBe(0)
  expect(daysLeft('2026-12-26', new Date(2026, 11, 27))).toBe(-1)
})

test('деньги пишутся так, как принято в языке', () => {
  expect(money(5760.4, 'USD', 'ru')).toBe(`$5${NBSP}760`)
  expect(money(5760, 'USD', 'en')).toBe('$5,760')
  expect(money(52372, 'KZT', 'kk')).toBe(`52${NBSP}372${NBSP}₸`)
  expect(money(1000000, 'KRW', 'ru')).toBe(`₩1${NBSP}000${NBSP}000`)
  expect(money(900, 'CHF', 'ru')).toBe(`900${NBSP}CHF`)
})

test('даты на трёх языках не зависят от языка браузера', () => {
  expect(dayMonth('2027-01-06', 'ru')).toBe(`6${NBSP}января`)
  expect(dayMonth('2027-01-06', 'kk')).toBe(`6${NBSP}қаңтар`)
  expect(dayMonth('2027-01-06', 'en')).toBe(`6${NBSP}January`)
  expect(fullDate('2027-01-06', 'ru')).toBe(`6${NBSP}января 2027`)
  expect(fullDate('2027-01-06', 'kk')).toBe(`2027 жылғы 6${NBSP}қаңтар`)
})

test('год пишется, только если он не текущий', () => {
  const today = new Date(2026, 11, 27)
  expect(shortDate('2026-12-30', 'ru', today)).toBe(`30${NBSP}декабря`)
  expect(shortDate('2027-01-06', 'ru', today)).toBe(`6${NBSP}января 2027`)
})
