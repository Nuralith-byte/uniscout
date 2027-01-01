import postcss from 'postcss'
import { expect, test } from 'vitest'
import { textSize } from './text-size'

const built = (css: string) => postcss([textSize]).process(css, { from: undefined }).css

test('крупный шрифт в настройках браузера увеличивает и буквы, и место для них', () => {
  expect(built('.btn { min-height: 46px; padding: 8px 20px; font-size: 15.5px }')).toBe(
    '.btn { min-height: 2.875rem; padding: 0.5rem 1.25rem; font-size: 0.96875rem }',
  )
  expect(built('.a { margin: 0 0 6px -6px; font-size: clamp(27px, 9.2vw, 37px) }')).toBe(
    '.a { margin: 0 0 0.375rem -0.375rem; font-size: clamp(1.6875rem, 9.2vw, 2.3125rem) }',
  )
})

test('рамки и тонкие линии остаются тонкими', () => {
  const css = '.a { border: 1px solid; outline: 3px solid; box-shadow: 0 0 0 1px; text-decoration-thickness: 1.5px }'
  expect(built(css)).toBe(css)
})

test('с крупным шрифтом раньше включается вид для узкого экрана', () => {
  expect(built('@media (max-width: 640px) { .a { color: red } }')).toBe('@media (max-width: 40em) { .a { color: red } }')
  expect(built('@container (min-width: 420px) { .a { color: red } }')).toBe('@container (min-width: 26.25rem) { .a { color: red } }')
})

test('картинки внутри стилей не меняются', () => {
  const css = `.a { mask: url("data:image/svg+xml,%3Csvg width='14px'%3E") }`
  expect(built(css)).toBe(css)
})
