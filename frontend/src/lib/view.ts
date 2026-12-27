import { WORLD, type Point } from './geo'

/** Что видно на экране: точка карты p рисуется в (x + k·p.x, y + k·p.y). */
export interface View {
  k: number
  x: number
  y: number
}
export interface Size {
  w: number
  h: number
}
export interface Pad {
  top: number
  right: number
  bottom: number
  left: number
}

export const toScreen = (v: View, p: Point): Point => ({ x: v.x + v.k * p.x, y: v.y + v.k * p.y })
export const toWorld = (v: View, p: Point): Point => ({ x: (p.x - v.x) / v.k, y: (p.y - v.y) / v.k })

/** Новый масштаб, при котором точка экрана at остаётся на своём месте. */
export function zoomAt(v: View, at: Point, k: number): View {
  const under = toWorld(v, at)
  return { k, x: at.x - k * under.x, y: at.y - k * under.y }
}

/** Самый крупный масштаб, при котором видны все точки, но не крупнее max. */
export function fit(points: Point[], size: Size, pad: Pad, max: number): View {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const free = { w: Math.max(size.w - pad.left - pad.right, 1), h: Math.max(size.h - pad.top - pad.bottom, 1) }
  const k = Math.min(max, free.w / Math.max(right - left, 1e-6), free.h / Math.max(bottom - top, 1e-6))
  return {
    k,
    x: pad.left + free.w / 2 - (k * (left + right)) / 2,
    y: pad.top + free.h / 2 - (k * (top + bottom)) / 2,
  }
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max)

/** Середина экрана всегда остаётся над картой, поэтому потерять её нельзя. */
export const bounded = (v: View, size: Size): View => ({
  k: v.k,
  x: clamp(v.x, size.w / 2 - v.k * WORLD.w, size.w / 2),
  y: clamp(v.y, size.h / 2 - v.k * WORLD.h, size.h / 2),
})

/** Пока палец на экране, за край карта идёт в пять раз медленнее. С give = 5 считает обратно. */
export function rubber(v: View, size: Size, give = 0.2): View {
  const edge = bounded(v, size)
  return { k: v.k, x: edge.x + (v.x - edge.x) * give, y: edge.y + (v.y - edge.y) * give }
}

/** Первый вид карты: все вузы сразу, а если так выходит слишком мелко (телефон) — вокруг Казахстана. */
export function opening(points: Point[], home: Point, size: Size, pad: Pad): View {
  const all = fit([home, ...points], size, pad, 6)
  const k = (0.62 * size.h) / WORLD.h
  return all.k >= k ? all : { k, x: size.w * 0.55 - k * home.x, y: size.h * 0.42 - k * home.y }
}

/** Плавный перелёт: на долгом пути карта сначала отдаляется, потом приближается.
 * Формулы из статьи van Wijk и Nuij «Smooth and efficient zooming and panning» (2003), кривизна пути √2. */
export function flight(from: View, to: View, size: Size): { duration: number; at: (t: number) => View } {
  const middle = { x: size.w / 2, y: size.h / 2 }
  const [a, b] = [toWorld(from, middle), toWorld(to, middle)]
  const [w0, w1] = [size.w / from.k, size.w / to.k] // сколько клеток карты помещается на экране
  const far = Math.hypot(b.x - a.x, b.y - a.y)
  const curve = Math.SQRT2

  let length: number
  let step: (s: number) => { way: number; w: number }
  if (far < 1e-6) {
    length = Math.abs(Math.log(w1 / w0)) / curve
    step = (s) => ({ way: 0, w: w0 * Math.exp(Math.sign(w1 - w0) * curve * s) })
  } else {
    const angle = (w: number, sign: number) => {
      const q = (w1 * w1 - w0 * w0 + sign * 4 * far * far) / (4 * w * far)
      return Math.log(Math.sqrt(q * q + 1) - q)
    }
    const [r0, r1] = [angle(w0, 1), angle(w1, -1)]
    length = (r1 - r0) / curve
    step = (s) => ({
      way: (w0 / (2 * far)) * (Math.cosh(r0) * Math.tanh(curve * s + r0) - Math.sinh(r0)),
      w: (w0 * Math.cosh(r0)) / Math.cosh(curve * s + r0),
    })
  }

  return {
    duration: Math.min(220 + 260 * length, 900),
    at(t) {
      if (t <= 0 || length < 1e-6) return from
      if (t >= 1) return to
      const { way, w } = step(t * length)
      const k = size.w / w
      return { k, x: middle.x - k * (a.x + (b.x - a.x) * way), y: middle.y - k * (a.y + (b.y - a.y) * way) }
    },
  }
}
