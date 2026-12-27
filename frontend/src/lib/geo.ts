import world from '../geo/world.json'

/** Место на карте в её клетках: одна клетка — 0,6° долготы. */
export interface Point {
  x: number
  y: number
}
interface Coords {
  lat: number
  lon: number
}

export const HOME: Coords = { lat: 51.1694, lon: 71.4491 } // Астана
export const WORLD = { w: world.cols, h: world.lines.length }

export const project = ({ lat, lon }: Coords): Point => ({
  x: (((lon - world.west) % 360) + 360) % 360 / world.step,
  y: ((world.north - lat) * world.stretch) / world.step,
})

/** Страна в этой точке карты или пустая строка, если там вода. */
export function countryAt({ x, y }: Point): string {
  const line = world.lines[Math.floor(y)]
  if (!line || x < 0) return ''
  let edge = 0
  for (let i = 0; i < line.length; i += 3) {
    edge += line[i]
    if (x < edge) return ''
    edge += line[i + 1]
    if (x < edge) return world.countries[line[i + 2]]
  }
  return ''
}

/** Все точки суши. Сначала самые редкие (level 0), за ними те, что появляются при приближении. */
export function landDots() {
  const levels: { x: number; y: number; country: string }[][] = [[], [], []]
  world.lines.forEach((line, row) => {
    let col = 0
    for (let i = 0; i < line.length; i += 3) {
      col += line[i]
      for (const end = col + line[i + 1]; col < end; col++) {
        const level = col % 4 === 1 && row % 4 === 1 ? 0 : col % 2 === 1 && row % 2 === 1 ? 1 : 2
        levels[level].push({ x: col + 0.5, y: row + 0.5, country: world.countries[line[i + 2]] })
      }
    }
  })
  return levels
}

export function distanceKm(a: Coords, b: Coords): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180
  const half = (from: number, to: number) => Math.sin(rad(to - from) / 2) ** 2
  const h = half(a.lat, b.lat) + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * half(a.lon, b.lon)
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export const roughKm = (km: number) => {
  const step = km >= 1000 ? 100 : 10
  return Math.round(km / step) * step
}

// С 1 марта 2024 года в Казахстане один часовой пояс. Старые телефоны об этом не знают
const HOME_OFFSET = 5
const KAZAKHSTAN = /^Asia\/(Almaty|Aqtau|Aqtobe|Atyrau|Oral|Qostanay|Qyzylorda)$/

/** Сколько там времени и на сколько часов оно впереди (или позади) нашего. */
export function timeIn(timezone: string | null, at: Date): { clock: string; hours: number } | null {
  if (!timezone) return null
  let offset = HOME_OFFSET
  if (!KAZAKHSTAN.test(timezone)) {
    try {
      offset = utcOffset(timezone, at)
    } catch {
      return null // такого пояса браузер не знает
    }
  }
  const there = new Date(at.getTime() + offset * 3_600_000)
  return { clock: there.toISOString().slice(11, 16), hours: offset - HOME_OFFSET }
}

function utcOffset(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  }).formatToParts(at)
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const local = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'))
  return Math.round((local - at.getTime()) / 900_000) / 4
}

export const REGIONS = ['europe', 'asia', 'america', 'oceania'] as const
export type Region = (typeof REGIONS)[number]
const BY_ZONE: Record<string, Region> = {
  Europe: 'europe', Atlantic: 'europe', Asia: 'asia', America: 'america', Australia: 'oceania', Pacific: 'oceania',
}
export const regionOf = (timezone: string | null): Region | null => BY_ZONE[timezone?.split('/')[0] ?? ''] ?? null

export interface Group<P> extends Point {
  items: P[]
}

/** Собирает метки, которые ближе gap друг к другу, пока ни одна пара не будет налезать. */
export function grouped<P extends Point>(pins: P[], gap: number): Group<P>[] {
  let groups = pins.map((pin): Group<P> => ({ x: pin.x, y: pin.y, items: [pin] }))
  for (;;) {
    const next: Group<P>[] = []
    for (const group of groups) {
      const i = next.findIndex((other) => Math.hypot(other.x - group.x, other.y - group.y) < gap)
      if (i < 0) {
        next.push(group)
        continue
      }
      const items = [...next[i].items, ...group.items]
      const mean = (axis: 'x' | 'y') => items.reduce((sum, pin) => sum + pin[axis], 0) / items.length
      next[i] = { x: mean('x'), y: mean('y'), items }
    }
    if (next.length === groups.length) return next
    groups = next
  }
}

/** Масштаб от from до max, при котором метка выходит из скопления. Если не выходит, остаётся from. */
export function aloneFrom<P extends Point>(pins: P[], pin: P, gap: number, from: number, max: number): number {
  for (let k = from; k <= max; k *= 1.25) {
    if (grouped(pins, gap / k).some(({ items }) => items.length === 1 && items[0] === pin)) return k
  }
  return from
}
