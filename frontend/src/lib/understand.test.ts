import { expect, test } from 'vitest'
import { describe } from './achievement'
import { EMPTY_FORM } from './form'
import { takeIn, understand } from './understand'

const texts = (from: string) => understand(from).achievements.map((one) => one.text)

test('рассказ одним текстом раскладывается по местам', () => {
  const found = understand(`Привет! Сдал IELTS на 6.5 и SAT на 1350, ЕНТ 118 баллов. Средний балл 4,8.
2 место на областной олимпиаде по физике, 2025
Волонтёр в приюте для животных, 2 года`)
  expect(found.scores).toEqual({ ielts: 6.5, sat: 1350, unt: 118, gpa: 4.8 })
  expect(found.achievements.map((one) => [one.text, one.kind])).toEqual([
    ['2 место на областной олимпиаде по физике, 2025', 'honor'],
    ['Волонтёр в приюте для животных, 2 года', 'activity'],
  ])
  expect(found.achievements[0].en).toBe('2nd place, Regional Physics Olympiad, 2025')
  expect(found.skipped).toEqual([])
})

test('баллы узнаются в разном написании', () => {
  const scores = (text: string) => understand(text).scores
  expect(scores('айлтс 7,0')).toEqual({ ielts: 7 })
  expect(scores('IELTS — overall 7.5 (L 8, R 7.5, W 6.5, S 7)')).toEqual({ ielts: 7.5 })
  expect(scores('6.5 IELTS, 1420 SAT')).toEqual({ ielts: 6.5, sat: 1420 })
  expect(scores('сат: 1490 / 1600')).toEqual({ sat: 1490 })
  expect(scores('118/140 на ЕНТ')).toEqual({ unt: 118 })
  expect(scores('ҰБТ 121 балл, орташа балым 4.9')).toEqual({ unt: 121, gpa: 4.9 })
  expect(scores('UNT 97, GPA 4.7/5')).toEqual({ unt: 97, gpa: 4.7 })
  expect(scores('SAT 1350 (Math 750, EBRW 600)')).toEqual({ sat: 1350 })
  expect(scores('Аттестат 5.0')).toEqual({ gpa: 5 })
  expect(scores('Средний балл аттестата 4.95')).toEqual({ gpa: 4.95 })
  expect(scores('IELTS: L 7.0 R 6.5 W 6.0 S 6.5 overall 6.5')).toEqual({ ielts: 6.5 })
  expect(scores('Айелтс сдавал в марте 2026, балл 7')).toEqual({ ielts: 7 })
  expect(scores('ЕНТ 2026: 118')).toEqual({ unt: 118 })
  for (const text of ['I took the SAT and got 1400', 'Сдал SAT и получил 1400', 'SAT тапсырдым және 1400 алдым', 'Сдавал SAT, 1400 баллов', 'SAT 5 октября сдавал, 1400'])
    expect([text, understand(text)]).toMatchObject([text, { scores: { sat: 1400 }, achievements: [], skipped: [] }])
  expect(scores('Сдал SAT 1400 и 118 на ЕНТ')).toEqual({ sat: 1400, unt: 118 })
  expect(scores('Сдал IELTS, 7 лет занимаюсь футболом')).toEqual({})
  expect(scores('бюджет 0, нужен полный грант')).toEqual({ budget: 0 })
  expect(understand('бюджет 50')).toMatchObject({ scores: {}, skipped: ['бюджет 50'] }) // пятьдесят чего? Лучше переспросить
})

test('части слов за экзамен не принимаются', () => {
  const found = understand('Документы 118 студентам помог собрать')
  expect(found.scores).toEqual({})
  expect(texts('Документы 118 студентам помог собрать')).toHaveLength(1)
})

test('балл не по той шкале не выдаётся за аттестат', () => {
  const found = understand('GPA 3.8/4.0')
  expect(found.scores).toEqual({})
  expect(found.exams).toEqual(['GPA 3.8/4.0'])
  expect(understand('GPA 3.9').exams).toEqual(['GPA 3.9']) // шкала неизвестна
  expect(understand('Средний балл 3.9').scores).toEqual({ gpa: 3.9 }) // так говорят про пятибалльную
  expect(understand('GPA 95/100').exams).toEqual(['GPA 95/100'])
})

test('невозможный балл и планы не становятся результатом', () => {
  expect(understand('IELTS 65')).toMatchObject({ scores: {}, achievements: [], skipped: ['IELTS 65'] })
  expect(understand('SAT 1355')).toMatchObject({ scores: {}, skipped: ['SAT 1355'] })
  expect(understand('SAT Math 750')).toMatchObject({ scores: {}, achievements: [], skipped: ['SAT Math 750'] })
  expect(understand('Планирую сдать IELTS на 7 в марте')).toMatchObject({ scores: {}, skipped: ['Планирую сдать IELTS на 7 в марте'] })
  expect(understand('SAT 1350, хочу IELTS 7')).toMatchObject({ scores: { sat: 1350 }, skipped: ['хочу IELTS 7'] })
  for (const text of ['IELTS 7 марта сдаю', 'ТОЕФЛ сдаю в марте', 'В июне сдам SAT', 'SAT буду сдавать летом', 'I will take the SAT in June', 'Taking IELTS in March', 'SAT retake in June'])
    expect([text, understand(text)]).toEqual([text, { scores: {}, exams: [], ieltsDate: null, achievements: [], skipped: [text] }])
})

test('другие экзамены остаются строкой', () => {
  expect(understand('TOEFL 95, NUET 180; HSK 4, Duolingo 120').exams).toEqual(['TOEFL 95', 'NUET 180', 'HSK 4', 'Duolingo 120'])
  expect(understand('тоефл — 101 балл').exams).toEqual(['TOEFL 101'])
  expect(understand('TOPIK 3 уровень').exams).toEqual(['TOPIK 3'])
})

test('дата IELTS рядом с баллом запоминается, как бы её ни написали', () => {
  for (const text of [
    'IELTS 6.5 от 12.03.2026', 'IELTS 6.5 (12.03.2026)', 'IELTS 6.5 (сдал 12/3/2026)', 'IELTS 6.5 (L 7, R 6, W 6, S 7) от 12.03.2026', 'IELTS 6.5 2026-03-12', 'IELTS 6.5, 12.03.26',
    'IELTS 6.5 от 12 марта 2026 года', 'IELTS 6.5, 12 марта 2026 г.', 'сдал IELTS 12 марта 2026 на 6.5', '12.03.2026 сдал IELTS на 6.5',
    'IELTS 6.5 taken on 12 March 2026', 'IELTS 6.5 (March 12, 2026)', '2026 жылғы 12 наурыз IELTS 6.5', 'IELTS 6.5, 2026 ж. 12 наурыз',
  ])
    expect([text, understand(text)]).toEqual([text, { scores: { ielts: 6.5 }, exams: [], ieltsDate: '2026-03-12', achievements: [], skipped: [] }])
})

test('неполная дата не запоминается, но и достижением не становится', () => {
  for (const text of ['IELTS 6.5, март 2026', 'IELTS 6.5 март 2026', 'IELTS 6.5 в 2026 году', 'IELTS 6.5 от 12.03', 'IELTS 6.5 31.02.2026', 'IELTS 6.5 от 45.13.2026', 'IELTS 6.5 в марте'])
    expect([text, understand(text)]).toEqual([text, { scores: { ielts: 6.5 }, exams: [], ieltsDate: null, achievements: [], skipped: [] }])
})

test('дата относится к своему экзамену, а дата достижения остаётся с ним', () => {
  const found = understand('SAT 1350 от 05.10.2025, IELTS 6.5 от 12.03.2026, 2 место на олимпиаде по физике 20.11.2025')
  expect([found.scores, found.ieltsDate]).toEqual([{ sat: 1350, ielts: 6.5 }, '2026-03-12'])
  expect(found.achievements.map((one) => one.text)).toEqual(['2 место на олимпиаде по физике 20.11.2025'])
  expect(understand('IELTS 6.5, 2025 победитель хакатона').achievements.map((one) => one.text)).toEqual(['2025 победитель хакатона'])
  expect(understand('IELTS 6.5, SAT 1350 от 05.10.2025').ieltsDate).toBeNull()
})

test('бюджет понимается в долларах, тенге без курса не переводим', () => {
  expect(understand('Бюджет до 10 000$').scores).toEqual({ budget: 10_000 })
  expect(understand('budget $12,500 per year').scores).toEqual({ budget: 12_500 })
  expect(understand('бюджет 15 тыс долларов в год').scores).toEqual({ budget: 15_000 })
  expect(understand('бюджет 5 млн тенге')).toMatchObject({ scores: {}, skipped: ['бюджет 5 млн тенге'] })
})

test('достижения делятся по строкам, пунктам и предложениям, но не по каждой запятой', () => {
  expect(texts('1. Капитан школьной команды по баскетболу\n2) Президент дебатного клуба;\n• Грамота')).toEqual([
    'Капитан школьной команды по баскетболу',
    'Президент дебатного клуба',
    'Грамота',
  ])
  expect(texts('1 место, республиканская олимпиада по математике, 2025, президент дебатного клуба, волонтёр')).toEqual([
    '1 место, республиканская олимпиада по математике, 2025',
    'Президент дебатного клуба',
    'Волонтёр',
  ])
  expect(texts('Учился в кружке робототехники. Сделал робота, который моет окна. Живёт в г. Алматы')).toEqual([
    'Учился в кружке робототехники',
    'Сделал робота, который моет окна',
    'Живёт в г. Алматы',
  ])
})

test('достижение из середины предложения начинается с большой буквы, а названия не портятся', () => {
  expect(texts('IELTS 7, основала клуб робототехники')).toEqual(['Основала клуб робототехники'])
  expect(texts('SAT 1400, облыстық олимпиада жеңімпазы')).toEqual(['Облыстық олимпиада жеңімпазы'])
  expect(texts('iOS-приложение для школы')).toEqual(['iOS-приложение для школы'])
  expect(understand('IELTS 7, captain of the debate team').achievements[0]).toMatchObject({ text: 'Captain of the debate team', en: 'Captain of the debate team' })
})

test('слова о себе не попадают в достижения, но и не пропадают молча', () => {
  const found = understand('Меня зовут Алия, мне 17 лет\nХочу поступить на грант в Корею\nIELTS в марте 2027\nГрамота')
  expect(found.achievements.map((one) => one.text)).toEqual(['Грамота'])
  expect(found.skipped).toEqual(['Меня зовут Алия, мне 17 лет', 'Хочу поступить на грант в Корею', 'IELTS в марте 2027'])
  expect(understand('Ассаламу алейкум! Добрый день. Сдал SAT 1450 с первой попытки')).toMatchObject({ scores: { sat: 1450 }, achievements: [], skipped: [] })
})

test('экзамен внутри достижения остаётся достижением', () => {
  expect(texts('Подготовил 3 друзей к IELTS')).toEqual(['Подготовил 3 друзей к IELTS'])
})

test('пустой и огромный текст не ломают разбор', { timeout: 60_000 }, () => {
  expect(understand('  \n ')).toEqual({ scores: {}, exams: [], ieltsDate: null, achievements: [], skipped: [] })
  // Обычно хватает секунды. Предел с запасом: занятый компьютер считает в десять раз дольше
  const started = performance.now()
  expect(understand('олимпиада по физике, '.repeat(2000)).achievements.length).toBeGreaterThan(0)
  expect(understand('а'.repeat(15_000)).achievements).toHaveLength(1)
  expect(performance.now() - started).toBeLessThan(10_000)
})

test('понятое добавляется к тому, что уже есть, без повторов', () => {
  const me = { sat: 1200, ielts: null, budget: 9000, unt: null, gpa: null, achievements: [describe('Грамота')] }
  const form = { ...EMPTY_FORM, exams: 'TOEFL 80, HSK 4' }
  const next = takeIn(understand('SAT 1350, IELTS 6.5 от 12.03.2026, TOEFL 95\nграмота\nВолонтёр'), me, form)
  expect(next.me).toMatchObject({ sat: 1350, ielts: 6.5, budget: 9000 })
  expect(next.me.achievements.map((one) => one.text)).toEqual(['Грамота', 'Волонтёр'])
  expect(next.form).toMatchObject({ ieltsDate: '2026-03-12', exams: 'HSK 4, TOEFL 95' })
  // Новый IELTS без даты: прежняя дата относилась к старому сертификату
  expect(takeIn(understand('IELTS 7'), next.me, next.form).form.ieltsDate).toBe('')
  expect(takeIn(understand('IELTS 6.5'), next.me, next.form).form.ieltsDate).toBe('2026-03-12')
})
