import { expect, test } from 'vitest'
import { PIN, shownTags } from './tags'

const pin = (x: number, y: number, width = 60) => ({ x, y, width })

test('подписи не налезают друг на друга: место получает та, что важнее', () => {
  expect(shownTags([pin(0, 0), pin(50, 0), pin(200, 0)])).toEqual([true, false, true])
})

test('подпись не закрывает чужую метку', () => {
  // вторая метка стоит прямо под первой, на месте её подписи
  expect(shownTags([pin(0, 0), pin(0, PIN)])).toEqual([false, true])
})

test('длинная подпись прячется, а короткая рядом помещается', () => {
  expect(shownTags([pin(0, 0, 40), pin(60, 0, 40)])).toEqual([true, true])
  expect(shownTags([pin(0, 0, 40), pin(60, 0, 100)])).toEqual([true, false])
})
