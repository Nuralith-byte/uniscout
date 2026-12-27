import { beforeEach, expect, test, vi } from 'vitest'

// Браузерная память: у Node своей нет
const saved = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => void saved.set(k, v),
  removeItem: (k: string) => void saved.delete(k),
})

const load = async () => ({
  ...(await import('./favorites')),
  ...(await import('./compare')),
  ...(await import('./applications')),
  ...(await import('./profile')),
  ...(await import('./form')),
})

beforeEach(() => {
  saved.clear()
  vi.resetModules()
})

test('избранное читается в прежнем формате и переживает мусор', async () => {
  saved.set('uniscout.favorites', '[3,1]')
  const { favorites, toggleFavorite } = await load()
  expect(favorites.get()).toEqual([3, 1])
  toggleFavorite(3)
  toggleFavorite(7)
  expect(saved.get('uniscout.favorites')).toBe('[1,7]')

  for (const junk of ['{"a":1}', 'не json', '[1,"x",null,-5,2.5]']) {
    vi.resetModules()
    saved.set('uniscout.favorites', junk)
    expect((await load()).favorites.get()).toEqual(junk.startsWith('[') ? [1] : [])
  }
})

test('в сравнение влезает четыре вуза, лишний не вытесняет выбранных', async () => {
  const { compare, toggleCompare } = await load()
  for (const id of [1, 2, 3, 4]) expect(toggleCompare(id)).toBe(true)
  expect(toggleCompare(5)).toBe(false)
  expect(compare.get()).toEqual([1, 2, 3, 4])
  expect(toggleCompare(2)).toBe(true)
  expect(toggleCompare(5)).toBe(true)
  expect(compare.get()).toEqual([1, 3, 4, 5])
})

test('заявка проходит путь от документов до ответа', async () => {
  const { applications, addApplication, updateApplication, removeApplication } = await load()
  addApplication({ kind: 'uni', ref: 2 })
  addApplication({ kind: 'uni', ref: 2 }) // второй раз тот же вуз не добавляется
  addApplication({ kind: 'grant', ref: 'gks-bachelor' })
  expect(applications.get().map((a) => a.ref)).toEqual([2, 'gks-bachelor'])
  expect(applications.get()[0]).toMatchObject({ status: 'preparing', sentOn: null })
  expect(applications.get()[0].docs.every((d) => !d.done)).toBe(true)

  updateApplication({ kind: 'uni', ref: 2 }, { status: 'sent' })
  expect(applications.get()[0].sentOn).toMatch(/^\d{4}-\d\d-\d\d$/)
  updateApplication({ kind: 'uni', ref: 2 }, { status: 'preparing' })
  expect(applications.get()[0].sentOn).toBeNull()

  removeApplication({ kind: 'uni', ref: 2 })
  expect(applications.get().map((a) => a.ref)).toEqual(['gks-bachelor'])
})

test('испорченная заявка отбрасывается, остальные остаются', async () => {
  saved.set('uniscout.applications', JSON.stringify([
    { kind: 'uni', ref: 5, status: 'sent', sentOn: '2026-12-01', docs: [{ id: 'essay', done: true }, 'мусор'] },
    { kind: 'uni', ref: 6, status: 'летит' },
    { kind: 'grant', ref: 7 },
    null,
  ]))
  const { applications } = await load()
  expect(applications.get()).toEqual([
    { kind: 'uni', ref: 5, status: 'sent', sentOn: '2026-12-01', docs: [{ id: 'essay', done: true }], ticks: [] },
  ])
})

test('баллы вне шкалы не принимаются', async () => {
  saved.set('uniscout.profile', JSON.stringify({ sat: 9000, ielts: 6.5, budget: -1, unt: '100' }))
  const { profile, hasScores } = await load()
  expect(profile.get()).toMatchObject({ sat: null, ielts: 6.5, budget: null, unt: null, achievements: [] })
  expect(hasScores(profile.get())).toBe(true)
  expect(hasScores({ ...profile.get(), ielts: null })).toBe(false)
})

test('достижения из прежней версии сайта не пропадают, а получают перевод и уровень', async () => {
  saved.set('uniscout.profile', JSON.stringify({ achievements: ['2 место на областной олимпиаде по физике', 5, '', { text: 'Кружок', en: 'Club', kind: 'activity', level: 'school' }, { text: 7 }, { text: 'Свой', en: 1, kind: 'x', level: 'y' }] }))
  const { profile } = await load()
  expect(profile.get().achievements).toEqual([
    { text: '2 место на областной олимпиаде по физике', en: '2nd place, Regional Physics Olympiad', kind: 'honor', level: 'regional' },
    { text: 'Кружок', en: 'Club', kind: 'activity', level: 'school' },
    { text: 'Свой', en: '', kind: 'activity', level: null },
  ])
})

test('анкета читается, а чужие поля и слишком длинные строки отбрасываются', async () => {
  saved.set('uniscout.form', JSON.stringify({ lastName: 'Akhmetova', iin: '070101500123', school: 'x'.repeat(5000), born: 5 }))
  const { form } = await load()
  expect(form.get()).toMatchObject({ lastName: 'Akhmetova', citizenship: 'Kazakhstan', school: '', born: '' })
  expect(form.get()).not.toHaveProperty('iin')
})

test('отметки агента хранятся вместе с заявкой', async () => {
  const { applications, addApplication, updateApplication } = await load()
  addApplication({ kind: 'grant', ref: 'gks-bachelor' })
  expect(applications.get()[0].ticks).toEqual([])
  updateApplication({ kind: 'grant', ref: 'gks-bachelor' }, { ticks: ['Младше 25 лет'] })
  expect(JSON.parse(saved.get('uniscout.applications')!)[0].ticks).toEqual(['Младше 25 лет'])
})

test('готовый паспорт отмечается сразу во всех нужных заявках', async () => {
  const { applications, addApplication, markDoc } = await load()
  for (const ref of [1, 2, 3]) addApplication({ kind: 'uni', ref })
  const ready = () => applications.get().map(({ docs }) => docs.filter((doc) => doc.done).map((doc) => doc.id))
  const first = [{ kind: 'uni', ref: 1 }, { kind: 'uni', ref: 2 }] as const
  markDoc([...first], 'passport', true)
  expect(ready()).toEqual([['passport'], ['passport'], []])
  markDoc([...first], 'passport', false)
  expect(ready()).toEqual([[], [], []])
})

test('запрет на запись не ломает сайт', async () => {
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('запрещено') }, setItem: () => { throw new Error('запрещено') } })
  const { favorites, toggleFavorite } = await load()
  toggleFavorite(1)
  expect(favorites.get()).toEqual([1])
})
