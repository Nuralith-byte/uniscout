import { WORLD, type Point } from '../lib/geo'
import { bounded, flight, rubber, toScreen, zoomAt, type Pad, type Size, type View } from '../lib/view'

export const MAX = 20 // самое крупное приближение: точек экрана на клетку карты

/** settle догоняет цель всё медленнее: инерция, колёсико, возврат от края. fly — перелёт по кнопке. */
type Motion =
  | { kind: 'settle'; goal: View; tau: number }
  | { kind: 'fly'; goal: View; trip: ReturnType<typeof flight>; start: number }

interface Handlers {
  /** Нарисовать кадр. true — на карте ещё что-то движется, нужен следующий. */
  draw: (view: View, size: Size, now: number) => boolean
  hover: (at: Point | null) => void
  /** Человек сам сдвинул или приблизил карту. */
  moved: () => void
}

const REST = { x: 0, y: 0, at: 0 }
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max)
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** Движение карты. React узнаёт только об итогах: перерисовывать страницу на каждый кадр слишком медленно. */
export class MapEngine {
  view: View = { k: 1, x: 0, y: 0 }
  size: Size = { w: 0, h: 0 }
  private motion: Motion | null = null
  private frame = 0
  private last = 0
  private fingers = new Map<number, Point>()
  private raw: View = this.view // где была бы карта без сопротивления у края
  private speed = REST
  private start: Point = REST
  private dragged = false
  private listeners = new AbortController()

  constructor(private root: HTMLElement, private on: Handlers) {
    const { signal } = this.listeners
    root.addEventListener('pointerdown', this.down, { signal })
    root.addEventListener('pointermove', this.move, { signal })
    root.addEventListener('pointerup', this.up, { signal })
    root.addEventListener('pointercancel', this.up, { signal })
    root.addEventListener('pointerleave', () => on.hover(null), { signal })
    root.addEventListener('wheel', this.wheel, { signal, passive: false })
    root.addEventListener('dblclick', (event) => this.zoom(2, this.point(event)), { signal })
    // Карту тянули, начав с метки: это не нажатие на метку
    root.addEventListener(
      'click',
      (event) => {
        if (this.dragged && event.detail > 0) event.stopPropagation()
      },
      { signal, capture: true },
    )
  }

  destroy() {
    this.listeners.abort()
    cancelAnimationFrame(this.frame)
  }

  /** Размер окна поменялся: середина экрана остаётся на том же месте карты. */
  resize(size: Size) {
    const { w, h } = this.size
    this.size = size
    this.motion = null
    if (w) {
      const k = Math.max(this.view.k, this.least)
      const middle = { x: size.w / 2, y: size.h / 2 }
      const moved = { ...this.view, x: this.view.x + (size.w - w) / 2, y: this.view.y + (size.h - h) / 2 }
      this.view = bounded(zoomAt(moved, middle, k), size)
    }
    this.on.draw(this.view, size, performance.now()) // сразу: холст с новым размером пустой
  }

  /** Перелететь к виду или, если jump, сразу его показать. */
  go(target: View, jump = false) {
    const middle = { x: this.size.w / 2, y: this.size.h / 2 }
    const goal = bounded(zoomAt(target, middle, clamp(target.k, this.least, MAX)), this.size)
    if (jump || calm.matches) {
      this.motion = null
      this.view = goal
    } else this.motion = { kind: 'fly', goal, trip: flight(this.view, goal, this.size), start: performance.now() }
    this.wake()
  }

  /** Где карта окажется, когда остановится. */
  get goal() {
    return this.motion?.goal ?? this.view
  }

  /** Подвинуть карту ровно настолько, чтобы точка оказалась на свободном месте. Масштаб — не мельче k. */
  reveal(point: Point, pad: Pad, k = 0) {
    const now = this.goal
    const view = k > now.k ? zoomAt(now, toScreen(now, point), k) : now
    const at = toScreen(view, point)
    const x = clamp(at.x, pad.left, Math.max(this.size.w - pad.right, pad.left))
    const y = clamp(at.y, pad.top, Math.max(this.size.h - pad.bottom, pad.top))
    if (view !== now || x !== at.x || y !== at.y) this.go({ ...view, x: view.x + x - at.x, y: view.y + y - at.y })
  }

  zoom(factor: number, at: Point = { x: this.size.w / 2, y: this.size.h / 2 }, tau = 90) {
    const from = this.goal
    this.settle(bounded(zoomAt(from, at, clamp(from.k * factor, this.least, MAX)), this.size), tau)
    this.on.moved()
  }

  pan(x: number, y: number) {
    const from = this.goal
    this.settle(bounded({ ...from, x: from.x + x, y: from.y + y }, this.size), 80)
    this.on.moved()
  }

  wake = () => {
    if (this.frame) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  /** Мельче не бывает: на экране вся карта. */
  private get least() {
    return Math.min(this.size.w / WORLD.w, this.size.h / WORLD.h)
  }

  private settle(goal: View, tau: number) {
    if (calm.matches) this.view = goal
    this.motion = calm.matches ? null : { kind: 'settle', goal, tau }
    this.wake()
  }

  private tick = (now: number) => {
    const { motion, view } = this
    const passed = clamp(now - this.last, 0, 50)
    this.last = now
    this.frame = 0
    if (motion?.kind === 'settle') {
      const { goal } = motion
      const left = Math.exp(-passed / motion.tau)
      const near = Math.abs(goal.x - view.x) + Math.abs(goal.y - view.y) < 0.3 && Math.abs(goal.k / view.k - 1) < 0.0005
      const mix = (key: keyof View) => goal[key] + (view[key] - goal[key]) * left
      this.view = near ? goal : { k: mix('k'), x: mix('x'), y: mix('y') }
      if (near) this.motion = null
    } else if (motion) {
      const t = clamp((now - motion.start) / motion.trip.duration, 0, 1)
      this.view = motion.trip.at(easeInOut(t))
      if (t === 1) this.motion = null
    }
    const drawing = this.on.draw(this.view, this.size, now)
    if ((this.motion || drawing) && !this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  private point(event: MouseEvent): Point {
    const box = this.root.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  private down = (event: PointerEvent) => {
    if (event.button !== 0) return
    const at = this.point(event)
    this.dragged = this.fingers.size > 0
    this.fingers.set(event.pointerId, at)
    this.start = at
    this.speed = REST
    this.motion = null // карту можно поймать на лету
    this.raw = rubber(this.view, this.size, 5)
    this.on.hover(null)
  }

  private move = (event: PointerEvent) => {
    const now = this.point(event)
    let was = this.fingers.get(event.pointerId)
    if (!was) {
      if (event.pointerType === 'mouse') this.on.hover(event.target === this.root || event.target instanceof HTMLCanvasElement ? now : null)
      return
    }
    if (!this.dragged) {
      if (Math.hypot(now.x - this.start.x, now.y - this.start.y) < 5) return // рука дрогнула при нажатии
      this.dragged = true
      this.root.setPointerCapture(event.pointerId)
      this.on.moved()
      was = this.start // точка, за которую взялись, остаётся под пальцем
    }
    const [dx, dy] = [now.x - was.x, now.y - was.y]
    this.fingers.set(event.pointerId, now)
    const other = [...this.fingers].find(([id]) => id !== event.pointerId)?.[1]
    if (other) {
      // Два пальца: карта сдвигается за их серединой и растягивается вместе с расстоянием между ними
      const stretch = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(Math.hypot(was.x - other.x, was.y - other.y), 1)
      const k = clamp(this.raw.k * stretch, this.least * 0.8, MAX * 1.2)
      const middle = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
      this.raw = zoomAt({ ...this.raw, x: this.raw.x + dx / 2, y: this.raw.y + dy / 2 }, middle, k)
      this.start = middle
    } else {
      this.raw = { ...this.raw, x: this.raw.x + dx, y: this.raw.y + dy }
      if (dx || dy) {
        const ms = Math.max(event.timeStamp - this.speed.at, 8)
        this.speed = { x: dx / ms, y: dy / ms, at: event.timeStamp }
      }
    }
    this.view = rubber(this.raw, this.size)
    this.wake()
  }

  private up = (event: PointerEvent) => {
    if (!this.fingers.delete(event.pointerId) || !this.dragged) return
    if (this.fingers.size) {
      this.speed = REST // остался один палец после щипка: дальше он просто тянет
      return
    }
    // Палец остановился перед тем, как оторваться, или жест отменила система: инерции нет
    const thrown = event.type === 'pointerup' && event.timeStamp - this.speed.at < 50 && !calm.matches
    const { view, speed } = this
    const glide = thrown ? 300 : 0
    const free = zoomAt(view, this.start, clamp(view.k, this.least, MAX))
    const aim = { ...free, x: free.x + speed.x * glide, y: free.y + speed.y * glide }
    const goal = bounded(aim, this.size)
    this.settle(goal, goal.x === aim.x && goal.y === aim.y && glide ? glide : 110)
  }

  private wheel = (event: WheelEvent) => {
    event.preventDefault()
    const pixels = event.deltaY * [1, 33, 400][event.deltaMode]
    // Щипок на тачпаде приходит как колёсико с Ctrl, и шаги у него мелкие
    this.zoom(Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.0018)), this.point(event), 70)
  }
}
