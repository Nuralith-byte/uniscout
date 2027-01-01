import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, expect, test } from 'vitest'
import type { UniversityCard as Uni } from '../api/client'
import { language } from '../i18n'
import { EMPTY_FORM, form } from '../lib/form'
import { isoDate, shiftDate } from '../lib/format'
import { profile } from '../lib/profile'
import Letters from '../pages/Letters'
import Profile from '../pages/Profile'
import About from './About'
import { Count, SourceLinks } from './controls'
import Cover from './Cover'
import UniversityCard, { Price } from './UniversityCard'

beforeAll(() => language.set('ru'))

test('между ссылками на источники есть пробел: без него длинный список не переносится и растягивает страницу', () => {
  const html = renderToStaticMarkup(<SourceLinks urls={['https://a.example/1', 'https://b.example/2']} />)
  expect(html).toContain('</a> <a')
})

test('без фотографии размер букв подбирается по самому длинному слову', () => {
  const uni = { id: 1, name_en: 'Satbayev University', short_name: 'КазНИТУ им. Сатпаева', photo: null }
  expect(renderToStaticMarkup(<Cover of={uni} />)).toContain('--word:8')
})

test('вуз без фото подписан первыми буквами, а если слово в названии одно, то целиком', () => {
  const label = (name_en: string) => renderToStaticMarkup(<Cover of={{ id: 1, name_en, short_name: null, photo: null }} />).replace(/<[^>]*>/g, '')
  expect([label('Satbayev University'), label('ITMO')]).toEqual(['SU', 'ITMO'])
})

test('бесплатная учёба так и подписана, а не «$0 в год»', () => {
  const price = (tuition_usd: number | null, tuition_from: boolean) =>
    renderToStaticMarkup(<Price uni={{ tuition_usd, tuition_from, data_source: 'curated' }} />).replace(/<[^>]*>/g, '')
  expect(price(0, false)).toBe('бесплатно')
  expect(price(0, true)).toMatch(/^от \$0/) // зависит от программы: где-то платно
  expect(price(null, false)).toBe('цена уточняется')
})

/** Факты карточки: «Твои баллы: Не хватает / SAT 1520+, IELTS 7.5+». */
function facts(over: Partial<Uni>, scores: { sat: number | null; ielts: number | null; budget?: number }) {
  const before = profile.get()
  profile.set({ ...before, budget: null, ...scores })
  const uni = {
    id: 1, slug: 'one', name_en: 'One', name_ru: 'Один', country_code: 'US', photo: null, data_source: 'curated',
    tuition_usd: 66_720, tuition_from: false, sat_required: 'required', sat_min: 1520, sat_p25: null, ielts_min: 7.5,
    grant_level: 'full', grants_count: 1, next_deadline: shiftDate(isoDate(new Date()), 9), requirements_unknown: false, ...over,
  } as Uni
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <UniversityCard uni={uni} />
    </MemoryRouter>,
  )
  profile.set(before)
  const plain = (text: string) => text.replace(/<small>/g, ' / ').replace(/<[^>]*>/g, '').replace(/\u00a0/g, ' ')
  return [...html.matchAll(/<dt>(.*?)<\/dt><dd[^>]*>(.*?)<\/dd>/g)].map(([, name, value]) => `${plain(name)}: ${plain(value)}`)
}

test('в карточке сразу видны грант, цена, баллы и срок', () => {
  const [grant, price, scores, deadline] = facts({}, { sat: 1350, ielts: 6.5 })
  expect([grant, price, scores]).toEqual(['Грант: Полный грант', 'Год учёбы: $66 720 / без гранта', 'Твои баллы: Не хватает / SAT 1520+, IELTS 7.5+'])
  expect(deadline).toMatch(/^Подать до: \d+ [а-я]+ \/ осталось 9 дней$/)
})

test('карточка говорит, что хватает, что дороже бюджета и сколько всего грантов', () => {
  const cheap = { grant_level: 'partial' as const, grants_count: 3, sat_required: 'optional', ielts_min: 6.5, tuition_from: true, tuition_usd: 32_000 }
  expect(facts(cheap, { sat: 1350, ielts: 6.5, budget: 5000 }).slice(0, 3)).toEqual([
    'Грант: Скидка / всего 3 гранта', 'Год учёбы: от $32 000 / выше бюджета', 'Твои баллы: Хватает / IELTS 6.5+',
  ])
})

test('без баллов карточка показывает, какие нужны, а неизвестное называет неизвестным', () => {
  expect(facts({}, { sat: null, ielts: null })[2]).toBe('Нужные баллы: SAT 1520+, IELTS 7.5+')
  const empty = { sat_min: null, ielts_min: null, requirements_unknown: true, tuition_usd: null, next_deadline: null, grant_level: null, grants_count: 0 }
  expect(facts(empty, { sat: 1350, ielts: 6.5 })).toEqual([
    'Грант: нет в списке', 'Год учёбы: цена уточняется', 'Твои баллы: требования уточняй на сайте вуза', 'Подать до: дата уточняется',
  ])
})

test('пока баллов нет, страница просит их указать, а не пишет «подходит 0 вузов»', () => {
  const before = profile.get()
  const page = (ielts: number | null) => {
    profile.set({ ...before, sat: null, ielts, budget: null })
    return renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Profile />
        </MemoryRouter>
      </QueryClientProvider>,
    )
  }
  const hint = 'Укажи баллы, и здесь появятся подходящие вузы.'
  expect(page(null)).toContain(hint)
  expect(page(6.5)).not.toContain(hint)
  profile.set(before)
})

test('экзамены из анкеты стоят в «О тебе» через запятую, пустые пропускаются', () => {
  form.set({ ...EMPTY_FORM, exams: 'TOEFL 95, HSK 4,, TOPIK II level 5 ' })
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <About />
    </MemoryRouter>,
  )
  form.set(EMPTY_FORM)
  expect(html).toContain('<p class="facts">TOEFL 95, HSK 4, TOPIK II level 5</p>')
})

test('пока число не пришло, на кнопке занято место под две цифры', () => {
  expect(renderToStaticMarkup(<Count value={undefined} />)).toBe('<span>\u2007\u2007</span>')
  expect(renderToStaticMarkup(<Count value={0} />)).toBe('<span>0</span>')
})

test('раздел «Письма» открывается и у того, кто ещё ничего не добавил: сразу первый вопрос, а не бесконечная загрузка', () => {
  const page = (path: string) =>
    renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/letters" element={<Letters />} />
            <Route path="/letters/:tab" element={<Letters />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  expect(page('/letters')).toContain('Что ты хочешь изучать и зачем?')
  expect(page('/letters')).not.toContain('aria-busy')
  expect(page('/letters/interview')).toContain('Tell us about yourself.')
  expect(page('/letters/no-such-tab')).toContain('Такой страницы нет')
})
