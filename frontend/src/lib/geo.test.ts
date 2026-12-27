import { describe, expect, test } from 'vitest'
import { aloneFrom, countryAt, distanceKm, grouped, HOME, project, regionOf, roughKm, timeIn, WORLD } from './geo'

const MIT = { lat: 42.3601, lon: -71.0942 }
const KAIST = { lat: 36.3721, lon: 127.3604 }
const TUM = { lat: 48.1497, lon: 11.5679 }

test('запад слева, север сверху, а Чукотка за 180° не улетает на другой край', () => {
  const [astana, boston, seoul] = [project(HOME), project(MIT), project(KAIST)]
  expect(boston.x).toBeLessThan(astana.x)
  expect(seoul.x).toBeGreaterThan(astana.x)
  expect(astana.y).toBeLessThan(seoul.y)
  expect(project({ lat: 66, lon: -175 }).x).toBeGreaterThan(project({ lat: 66, lon: 175 }).x)
  for (const { x, y } of [astana, boston, seoul]) {
    expect(x).toBeGreaterThan(0)
    expect(x).toBeLessThan(WORLD.w)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(WORLD.h)
  }
})

test('по точке на карте узнаём страну', () => {
  expect(countryAt(project(HOME))).toBe('KZ')
  expect(countryAt(project(TUM))).toBe('DE')
  expect(countryAt(project({ lat: 30, lon: -40 }))).toBe('') // Атлантика
  expect(countryAt({ x: -3, y: 10 })).toBe('')
  expect(countryAt({ x: 10, y: WORLD.h + 1 })).toBe('')
})

test('расстояние от Астаны', () => {
  // Эталон посчитан отдельно и другой формулой
  expect(Math.abs(distanceKm(HOME, MIT) - 9003)).toBeLessThan(2)
  expect(Math.abs(distanceKm(HOME, KAIST) - 4653)).toBeLessThan(2)
  expect(Math.abs(distanceKm(HOME, TUM) - 4203)).toBeLessThan(2)
  expect(distanceKm(HOME, HOME)).toBe(0)
})

test('расстояние округляем: до километра оно всё равно неточное', () => {
  expect([9003, 4653, 963, 47].map(roughKm)).toEqual([9000, 4700, 960, 50])
})

describe('время там, где вуз', () => {
  const winter = new Date('2026-12-27T10:05:00Z') // в Казахстане 15:05
  const summer = new Date('2027-07-01T10:05:00Z')

  test('часы и разница с Казахстаном', () => {
    expect(timeIn('America/New_York', winter)).toEqual({ clock: '05:05', hours: -10 })
    expect(timeIn('Asia/Seoul', winter)).toEqual({ clock: '19:05', hours: 4 })
    expect(timeIn('Asia/Kolkata', winter)).toEqual({ clock: '15:35', hours: 0.5 })
  })

  test('летом Европа переводит часы, и разница меняется', () => {
    expect(timeIn('Europe/Berlin', winter)?.hours).toBe(-4)
    expect(timeIn('Europe/Berlin', summer)?.hours).toBe(-3)
  })

  test('в Казахстане один пояс, UTC+5, даже если телефон помнит старый', () => {
    expect(timeIn('Asia/Almaty', winter)).toEqual({ clock: '15:05', hours: 0 })
    expect(timeIn('Asia/Qostanay', winter)).toEqual({ clock: '15:05', hours: 0 })
  })

  test('полночь — это 00, а не 24', () => {
    expect(timeIn('Europe/London', new Date('2026-12-27T00:10:00Z'))?.clock).toBe('00:10')
  })

  test('пояс не указан или написан с ошибкой: молчим, а не падаем', () => {
    expect(timeIn(null, winter)).toBeNull()
    expect(timeIn('Марс/Кратер', winter)).toBeNull()
  })
})

test('часть света берём из названия часового пояса', () => {
  const zones = ['Europe/London', 'Asia/Seoul', 'America/Toronto', 'Australia/Sydney', 'Pacific/Auckland', 'Africa/Cairo', null]
  expect(zones.map(regionOf)).toEqual(['europe', 'asia', 'america', 'oceania', 'oceania', null, null])
})

describe('скопления меток', () => {
  const pin = (id: number, x: number, y = 0) => ({ id, x, y })

  test('соседи становятся одной меткой посередине, далёкие остаются сами по себе', () => {
    const found = grouped([pin(1, 0), pin(2, 4), pin(3, 50)], 10)
    expect(found.map(({ x, items }) => [x, items.map((p) => p.id)])).toEqual([
      [2, [1, 2]],
      [50, [3]],
    ])
  })

  test('после объединения метки тоже не налезают друг на друга', () => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const pins = Array.from({ length: 300 }, (_, i) => pin(i + 1, random() * 200, random() * 100))
    const found = grouped(pins, 12)
    for (const a of found) for (const b of found) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(12)
    expect(found.flatMap(({ items }) => items.map((p) => p.id)).sort((a, b) => a - b)).toEqual(pins.map((p) => p.id))
  })

  test('выбранный вуз выходит из скопления: масштаб растёт ровно настолько, чтобы он встал отдельно', () => {
    const pins = [pin(1, 0), pin(2, 4), pin(3, 50)]
    const k = aloneFrom(pins, pins[0], 40, 1, 20)
    expect(grouped(pins, 40 / k).some(({ items }) => items.length === 1 && items[0].id === 1)).toBe(true)
    expect(k).toBeLessThan(10 * 1.25)
    expect(aloneFrom(pins, pins[2], 40, 1, 20)).toBe(1) // и так стоит отдельно
    expect(aloneFrom([pin(1, 0), pin(2, 0)], pin(1, 0), 40, 3, 20)).toBe(3) // в одном здании: приближать без толку
  })
})
