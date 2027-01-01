import { expect, test } from 'vitest'
import { bend, byMonth, onRoute, scorePlaces } from './route'

test('маршрут начинается дома и кончается у вуза, середина выше обоих концов', () => {
  const [from, to] = [{ x: 0, y: 100 }, { x: 200, y: 60 }]
  expect(onRoute(from, to, 0)).toEqual(from)
  expect(onRoute(from, to, 1)).toEqual(to)
  expect(onRoute(from, to, 0.5).y).toBeLessThan(60)
  expect(bend(from, to).x).toBe(100)
})

test('сроки по месяцам: от этого месяца подряд, пустые месяцы тоже видны', () => {
  const today = new Date(2026, 11, 30)
  const months = byMonth(['2027-01-06', '2027-01-15', '2027-03-01'], today)
  expect(months.map(({ month, count }) => [month, count])).toEqual([['2026-12', 0], ['2027-01', 2], ['2027-02', 0], ['2027-03', 1], ['2027-04', 0], ['2027-05', 0]])
  // Срок дальше полугода: ряд растёт, но не длиннее года
  expect(byMonth(['2027-07-20'], today)).toHaveLength(8)
  expect(byMonth(['2029-01-01'], today)).toHaveLength(12)
  expect(byMonth([], today)).toHaveLength(6)
})

test('мой балл среди требований: сколько вузов уже открыто', () => {
  const needs = [{ name: 'MIT', need: 7.5 }, { name: 'UCL', need: 7 }, { name: 'KAIST', need: 6.5 }, { name: 'UofT', need: 6.5 }]
  const { enough, total, places, mine } = scorePlaces(needs, 6.5, 5, 9)
  expect([enough, total, mine]).toEqual([2, 4, 37.5])
  // Одинаковое требование — одна отметка
  expect(places).toEqual([{ need: 6.5, at: 37.5, names: ['KAIST', 'UofT'], ok: true }, { need: 7, at: 50, names: ['UCL'], ok: false }, { need: 7.5, at: 62.5, names: ['MIT'], ok: false }])
  expect(scorePlaces(needs, null, 5, 9).mine).toBeNull()
  expect(scorePlaces([{ name: 'A', need: 4 }], 9.5, 5, 9)).toMatchObject({ mine: 100, places: [{ at: 0 }] })
})
