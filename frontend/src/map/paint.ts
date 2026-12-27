import { HOME, project, type Point } from '../lib/geo'
import { toScreen, type Size, type View } from '../lib/view'

const START = project(HOME)
const ARC_TIME = 500

export interface Arcs {
  ends: Point[] // куда ведут дуги из Казахстана
  target: { to: Point; since: number } | null // выбранный вуз и когда его выбрали
  calm: boolean
}

const COLORS = ['land', 'busy', 'hover', 'home', 'arc', 'target'] as const
export type Palette = Record<(typeof COLORS)[number], string>
/** Цвета карты лежат в map.css вместе с остальным оформлением. */
export function readPalette(root: Element): Palette {
  const style = getComputedStyle(root)
  return Object.fromEntries(COLORS.map((name) => [name, style.getPropertyValue(`--map-${name}`).trim()])) as Palette
}

/** Рисует дуги. Возвращает true, пока дуга к выбранному вузу ещё не дорисована. */
export function paintArcs(ctx: CanvasRenderingContext2D, view: View, size: Size, palette: Palette, arcs: Arcs, now: number): boolean {
  ctx.clearRect(0, 0, size.w, size.h)
  const from = toScreen(view, START)
  const arc = (to: Point, part = 1) => {
    // Начало кривой Безье: part — какую долю пути уже нарисовали
    const top = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - Math.abs(to.x - from.x) * 0.3 }
    const mix = (a: Point, b: Point) => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part })
    const bend = mix(from, top)
    const end = mix(bend, mix(top, to))
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.quadraticCurveTo(bend.x, bend.y, end.x, end.y)
    ctx.stroke()
  }
  ctx.lineCap = 'round'
  ctx.lineWidth = 1.25
  ctx.strokeStyle = palette.arc
  for (const end of arcs.ends) arc(toScreen(view, end))
  if (!arcs.target) return false
  const t = arcs.calm ? 1 : Math.min(Math.max((now - arcs.target.since) / ARC_TIME, 0), 1)
  ctx.lineWidth = 2.5
  ctx.strokeStyle = palette.target
  arc(toScreen(view, arcs.target.to), 1 - (1 - t) ** 3)
  return t < 1
}
