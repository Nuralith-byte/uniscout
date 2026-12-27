import { describe, expect, test } from 'vitest'
import { HOME, project, WORLD } from './geo'
import { bounded, fit, flight, opening, rubber, toScreen, toWorld, zoomAt } from './view'

const size = { w: 1000, h: 700 }
const middle = { x: 500, y: 350 }

test('приближение держит на месте точку под курсором', () => {
  const view = { k: 2, x: -100, y: 30 }
  const cursor = { x: 300, y: 200 }
  const zoomed = zoomAt(view, cursor, 5)
  const now = toScreen(zoomed, toWorld(view, cursor))
  expect(zoomed.k).toBe(5)
  expect(now.x).toBeCloseTo(300)
  expect(now.y).toBeCloseTo(200)
})

describe('показать всё сразу', () => {
  const pad = { top: 100, right: 20, bottom: 40, left: 20 }

  test('каждая точка внутри отступов, и место не пропадает зря', () => {
    const view = fit([{ x: 100, y: 50 }, { x: 400, y: 120 }], size, pad, 50)
    const [a, b] = [toScreen(view, { x: 100, y: 50 }), toScreen(view, { x: 400, y: 120 })]
    expect(a.x).toBeCloseTo(20)
    expect(b.x).toBeCloseTo(980)
    expect((a.y + b.y) / 2).toBeCloseTo((100 + 660) / 2)
  })

  test('одну точку ставим в середину свободного места и не приближаем больше предела', () => {
    const view = fit([{ x: 100, y: 50 }], size, pad, 8)
    expect(view.k).toBe(8)
    expect(toScreen(view, { x: 100, y: 50 })).toEqual({ x: 500, y: 380 })
  })

  test('отступы больше самого экрана не ломают расчёт', () => {
    const view = fit([{ x: 1, y: 1 }, { x: 9, y: 9 }], { w: 30, h: 30 }, pad, 8)
    expect(view.k).toBeGreaterThan(0)
    expect(Number.isFinite(view.x + view.y)).toBe(true)
  })
})

describe('первый вид карты', () => {
  const pad = { top: 100, right: 30, bottom: 40, left: 30 }
  const home = project(HOME)
  const places = [{ lat: 33.4, lon: -111.9 }, { lat: 51.5, lon: -0.13 }, { lat: 37.5, lon: 127 }].map(project)
  const [arizona, london, seoul] = places
  const seen = (point: typeof home, view: ReturnType<typeof opening>, { w, h }: typeof size) => {
    const { x, y } = toScreen(view, point)
    return x > 20 && x < w - 20 && y > 20 && y < h - 20
  }

  test('на компьютере видны сразу все вузы', () => {
    const view = opening(places, home, size, pad)
    expect([home, ...places].every((point) => seen(point, view, size))).toBe(true)
  })

  test('на телефоне начинаем от Казахстана: весь мир вышел бы слишком мелким', () => {
    const phone = { w: 375, h: 640 }
    const view = opening(places, home, phone, pad)
    expect(view.k * WORLD.h).toBeGreaterThan(phone.h * 0.6)
    expect([home, london, seoul].every((point) => seen(point, view, phone))).toBe(true)
    expect(seen(arizona, view, phone)).toBe(false)
  })

  test('вузов нет: показываем Казахстан', () => {
    expect(seen(home, opening([], home, size, pad), size)).toBe(true)
  })
})

describe('края карты', () => {
  test('карту нельзя потерять: середина экрана всегда над ней', () => {
    expect(toWorld(bounded({ k: 2, x: 9000, y: 0 }, size), middle).x).toBeCloseTo(0)
    expect(toWorld(bounded({ k: 2, x: -9000, y: 0 }, size), middle).x).toBeCloseTo(WORLD.w)
    expect(bounded({ k: 2, x: -300, y: -20 }, size)).toEqual({ k: 2, x: -300, y: -20 })
  })

  test('за край палец тянет её с сопротивлением', () => {
    expect(rubber({ k: 2, x: 600, y: 0 }, size).x).toBeCloseTo(500 + 100 * 0.2)
    expect(rubber({ k: 2, x: 300, y: 0 }, size).x).toBe(300)
  })

  test('карту, оттянутую за край, можно поймать на лету без скачка', () => {
    const pulled = rubber({ k: 2, x: 600, y: -900 }, size)
    const caught = rubber(rubber(pulled, size, 5), size)
    expect(caught.x).toBeCloseTo(pulled.x)
    expect(caught.y).toBeCloseTo(pulled.y)
  })
})

describe('перелёт', () => {
  const over = (k: number, x: number, y: number) => ({ k, x: middle.x - k * x, y: middle.y - k * y })
  const america = over(6, 160, 80)
  const asia = over(6, 490, 90)
  const path = (from: typeof america, to: typeof america) => {
    const trip = flight(from, to, size)
    return { trip, scales: Array.from({ length: 21 }, (_, i) => trip.at(i / 20).k) }
  }

  test('начинается и заканчивается ровно там, где надо', () => {
    const { trip } = path(america, over(12, 490, 90))
    for (const key of ['k', 'x', 'y'] as const) {
      expect(trip.at(0)[key]).toBeCloseTo(america[key], 4)
      expect(trip.at(1)[key]).toBeCloseTo(over(12, 490, 90)[key], 4)
    }
  })

  test('через полмира карта в пути отдаляется, а рядом просто сдвигается', () => {
    expect(Math.min(...path(america, asia).scales)).toBeLessThan(4)
    expect(Math.min(...path(america, over(6, 163, 80)).scales)).toBeGreaterThan(5.9)
  })

  test('далёкий перелёт дольше близкого, но ждать не заставляет', () => {
    const [far, near] = [path(america, asia).trip.duration, path(america, over(6, 170, 80)).trip.duration]
    expect(far).toBeGreaterThan(near)
    expect(near).toBeGreaterThanOrEqual(200)
    expect(far).toBeLessThanOrEqual(900)
  })

  test('лететь некуда: остаёмся на месте', () => {
    expect(flight(asia, asia, size).at(0.5)).toEqual(asia)
  })
})
