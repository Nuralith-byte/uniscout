import type { Point } from './geo'

/** Вершина дуги: та же формула, что у дуг на большой карте. */
export const bend = (from: Point, to: Point): Point => ({ x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - Math.abs(to.x - from.x) * 0.3 })

/** Точка маршрута: 0 — дома, 1 — у вуза. */
export function onRoute(from: Point, to: Point, part: number): Point {
  const top = bend(from, to)
  const mix = (a: number, b: number, c: number) => (1 - part) ** 2 * a + 2 * (1 - part) * part * b + part ** 2 * c
  return { x: mix(from.x, top.x, to.x), y: mix(from.y, top.y, to.y) }
}

const monthOf = (year: number, month: number) => {
  const date = new Date(year, month, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** Сколько сроков в каждом месяце, начиная с этого: от полугода до года. */
export function byMonth(dates: string[], today = new Date()): { month: string; count: number }[] {
  const months = Array.from({ length: 12 }, (_, step) => monthOf(today.getFullYear(), today.getMonth() + step))
  const counted = months.map((month) => ({ month, count: dates.filter((date) => date.startsWith(month)).length }))
  const last = dates.some((date) => date.slice(0, 7) > months[11]) ? 11 : counted.reduce((far, { count }, at) => (count ? at : far), 0)
  return counted.slice(0, Math.max(6, last + 1))
}

/** Мой балл и требования вузов на одной шкале, места в процентах. */
export function scorePlaces(needs: { name: string; need: number }[], mine: number | null, min: number, max: number) {
  const at = (score: number) => Math.min(Math.max(((score - min) / (max - min)) * 100, 0), 100)
  const places = [...new Set(needs.map(({ need }) => need))]
    .sort((a, b) => a - b)
    .map((need) => ({ need, at: at(need), names: needs.filter((one) => one.need === need).map(({ name }) => name), ok: mine !== null && mine >= need }))
  return { places, mine: mine === null ? null : at(mine), enough: mine === null ? 0 : needs.filter(({ need }) => mine >= need).length, total: needs.length }
}
