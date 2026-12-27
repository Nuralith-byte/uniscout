import { expect, test } from 'vitest'
import { radii } from './land'

test('чем ближе карта, тем больше точек: сначала редкие, потом ещё, потом все', () => {
  expect(radii(1.5).map((r) => r > 0)).toEqual([true, false, false])
  expect(radii(4).map((r) => r > 0)).toEqual([true, true, false])
  expect(radii(9).map((r) => r > 0)).toEqual([true, true, true])
})

test('точки одного размера, когда приближение остановилось, и никогда не сливаются', () => {
  expect(new Set(radii(9)).size).toBe(1)
  for (let k = 0.5; k <= 20; k += 0.1) {
    const [first, second, third] = radii(k)
    if (first && second) expect(first + second).toBeLessThan(2 * Math.SQRT2 * k)
    if (third) expect(first + third).toBeLessThan(Math.SQRT2 * k)
    expect(2 * first).toBeLessThan(4 * k)
  }
})

test('рисунок не перескакивает: при плавном приближении точки растут понемногу', () => {
  for (let k = 0.5; k < 20; k += 0.02) {
    const [now, next] = [radii(k), radii(k + 0.02)]
    now.forEach((r, i) => expect(Math.abs(next[i] - r)).toBeLessThan(0.2))
  }
})
