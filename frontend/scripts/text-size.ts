import type { Plugin } from 'postcss'

// Кому мелко, тот ставит в браузере крупный шрифт. Размеры в px этой настройки не замечают,
// а в rem и em растут вместе с ней. Поэтому в файлах стилей пишем понятные px, а переводит сборка: 16px = 1rem.
const LINE = 3 // рамки и линии до трёх точек остаются тонкими

const grow = (css: string, unit: 'rem' | 'em') =>
  css.replace(/url\([^)]*\)|(\d*\.?\d+)px\b/g, (found, size) => (size > LINE ? `${size / 16}${unit}` : found))

export const textSize: Plugin = {
  postcssPlugin: 'text-size',
  Declaration(rule) {
    rule.value = grow(rule.value, 'rem')
  },
  AtRule(rule) {
    if (rule.name === 'media') rule.params = grow(rule.params, 'em')
    if (rule.name === 'container') rule.params = grow(rule.params, 'rem')
  },
}
