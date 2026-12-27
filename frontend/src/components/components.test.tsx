import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeAll, expect, test } from 'vitest'
import { language } from '../i18n'
import { EMPTY_FORM, form } from '../lib/form'
import About from './About'
import { Count, SourceLinks } from './controls'
import Cover from './Cover'
import { Price } from './UniversityCard'

beforeAll(() => language.set('ru'))

test('между ссылками на источники есть пробел: без него длинный список не переносится и растягивает страницу', () => {
  const html = renderToStaticMarkup(<SourceLinks urls={['https://a.example/1', 'https://b.example/2']} />)
  expect(html).toContain('</a> <a')
})

test('без фотографии размер букв подбирается по самому длинному слову', () => {
  const uni = { id: 1, name_en: 'Satbayev University', short_name: 'КазНИТУ им. Сатпаева', photo: null }
  expect(renderToStaticMarkup(<Cover of={uni} />)).toContain('--word:8')
})

test('бесплатная учёба так и подписана, а не «$0 в год»', () => {
  const price = (tuition_usd: number | null, tuition_from: boolean) =>
    renderToStaticMarkup(<Price uni={{ tuition_usd, tuition_from, data_source: 'curated' }} />).replace(/<[^>]*>/g, '')
  expect(price(0, false)).toBe('бесплатно')
  expect(price(0, true)).toMatch(/^от \$0/) // зависит от программы: где-то платно
  expect(price(null, false)).toBe('цена уточняется')
})

test('каждый экзамен из анкеты стоит в «О тебе» отдельно: длинный список в одной плашке не читается', () => {
  form.set({ ...EMPTY_FORM, exams: 'TOEFL 95, HSK 4,, TOPIK II level 5 ' })
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <About />
    </MemoryRouter>,
  )
  form.set(EMPTY_FORM)
  expect([...html.matchAll(/<li class="pill">([^<]*)<\/li>/g)].map(([, text]) => text)).toEqual(['TOEFL 95', 'HSK 4', 'TOPIK II level 5'])
})

test('пока число не пришло, на кнопке занято место под две цифры', () => {
  expect(renderToStaticMarkup(<Count value={undefined} />)).toBe('<span>\u2007\u2007</span>')
  expect(renderToStaticMarkup(<Count value={0} />)).toBe('<span>0</span>')
})
