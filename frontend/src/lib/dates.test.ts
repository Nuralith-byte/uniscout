import { expect, test } from 'vitest'
import { findDates } from './dates'

const read = (text: string) => findDates(text).map(({ start, end, iso }) => [text.slice(start, end), iso])

test('дата узнаётся в разных написаниях', () => {
  expect(read('12.03.2026')).toEqual([['12.03.2026', '2026-03-12']])
  expect(read('5/11/25')).toEqual([['5/11/25', '2025-11-05']])
  expect(read('с 2026-03-12')).toEqual([['2026-03-12', '2026-03-12']])
  expect(read('12 марта 2026 года')).toEqual([['12 марта 2026 года', '2026-03-12']])
  expect(read('5 мая 2026 г.')).toEqual([['5 мая 2026 г.', '2026-05-05']])
  expect(read('March 12, 2026')).toEqual([['March 12, 2026', '2026-03-12']])
  expect(read('12 Sept. 2026')).toEqual([['12 Sept. 2026', '2026-09-12']])
  expect(read('2026 жылғы 12 наурыз')).toEqual([['2026 жылғы 12 наурыз', '2026-03-12']])
  expect(read('2025 жылдың 12 желтоқсанындағы')).toEqual([['2025 жылдың 12 желтоқсанындағы', '2025-12-12']])
})

test('у неполной и невозможной даты дня нет', () => {
  for (const text of ['март 2026', '2026 год', '12 марта', 'октябрь', '12.03', '31.02.2026', '45.13.2026']) expect(read(text)).toEqual([[text, null]])
})

test('обычные слова и числа датой не считаются', () => {
  expect(read('майор, marathon, decathlon, 1350 баллов, 6.5, 4.12, 12.75 и 118/140')).toEqual([])
})
