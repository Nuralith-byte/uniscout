import { expect, test } from 'vitest'
import { headTags, policy } from './site-head'

test('страница не запустит чужой скрипт и не отправит данные на чужой адрес', () => {
  const rules = policy('https://uniscout-api.onrender.com/')
  expect(rules).toContain("default-src 'none'")
  expect(rules).toContain("script-src 'self';")
  expect(rules).toContain("connect-src 'self' https://uniscout-api.onrender.com;")
  expect(rules).not.toMatch(/unsafe|\*/)
  expect(policy('')).toContain("connect-src 'self';")
})

test('адрес сервера с опечаткой останавливает сборку, а не ломает сайт молча', () => {
  for (const wrong of ['uniscout-api.onrender.com', 'localhost:8000']) expect(() => policy(wrong)).toThrow('VITE_API_URL')
})

test('поисковики не найдут тестовый сайт, а основной найдут', () => {
  const robots = (site?: string) => headTags({ VITE_SITE: site }, []).filter((tag) => tag.attrs?.name === 'robots')
  expect(robots('test')[0].attrs?.content).toContain('noindex')
  expect(robots()).toEqual([])
})

test('шрифт русских и английских букв скачивается сразу, остальные по мере надобности', () => {
  const fonts = ['cyrillic', 'cyrillic-ext', 'latin', 'latin-ext', 'greek'].map((name) => `assets/commissioner-${name}-flar-normal-Ab1.woff2`)
  const loaded = headTags({}, ['assets/index-Xy.js', ...fonts]).filter((tag) => tag.attrs?.rel === 'preload')
  expect(loaded.map((tag) => tag.attrs?.href)).toEqual(['/' + fonts[0], '/' + fonts[2]])
})
