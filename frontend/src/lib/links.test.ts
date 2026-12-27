import { expect, test } from 'vitest'
import { safeUrl, siteNames } from './links'

test('ссылка из базы не может запустить код', () => {
  expect(safeUrl('https://www.mit.edu/apply')).toBe('https://www.mit.edu/apply')
  expect(safeUrl('http://example.kz')).toBe('http://example.kz/')
  for (const bad of ['javascript:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>', '//evil.com', '/local', 'mit.edu', '', null, undefined])
    expect(safeUrl(bad)).toBeNull()
})

test('в списке источников видно, чей это сайт', () => {
  expect(siteNames(['https://www.studyinkorea.go.kr/en/main.do'])).toEqual(['studyinkorea.go.kr'])
})

test('две страницы одного сайта не выглядят повтором', () => {
  expect(siteNames(['https://zakon.kz/a', 'https://egov.kz/', 'https://www.zakon.kz/b'])).toEqual(['zakon.kz', 'egov.kz', 'zakon.kz (2)'])
})
