import { expect, test } from 'vitest'
import { describe } from './achievement'

const english = (text: string) => describe(text).en

test('награда: место, уровень, предмет и год становятся строкой на английском', () => {
  expect(describe('2 место на областной олимпиаде по физике, 2025')).toEqual({
    text: '2 место на областной олимпиаде по физике, 2025',
    en: '2nd place, Regional Physics Olympiad, 2025',
    kind: 'honor',
    level: 'regional',
  })
  expect(english('Я занял первое место в городском конкурсе по робототехнике')).toBe('1st place, City Robotics Competition')
  expect(english('Призёр республиканской олимпиады школьников по химии 2024 года')).toBe('Prize winner, National Chemistry Olympiad, 2024')
  expect(english('Диплом II степени, международный турнир по шахматам')).toBe('2nd degree diploma, International Chess Tournament')
  expect(english('Золотая медаль по плаванию')).toBe('Gold medal in swimming')
  expect(english('Чемпион Казахстана по дзюдо, 2023')).toBe('National Judo Champion, 2023')
  expect(english('11 место, республиканская олимпиада по математике')).toBe('11th place, National Mathematics Olympiad')
  expect(describe('«Алтын белгі»')).toMatchObject({ kind: 'honor', level: 'national', en: 'Altyn Belgi, national award for top school graduates' })
})

test('казахские строки понимаются так же', () => {
  expect(describe('Облыстық физика олимпиадасында 2-орын, 2025 жыл')).toMatchObject({
    en: '2nd place, Regional Physics Olympiad, 2025',
    kind: 'honor',
    level: 'regional',
  })
  expect(english('Республикалық математика олимпиадасының жеңімпазы')).toBe('Winner, National Mathematics Olympiad')
  expect(english('Мектеп пікірсайыс клубының президенті')).toBe('President of the school debate club')
  expect(english('Халықаралық байқауда 3-ші орын алдым')).toBe('3rd place, International Contest')
  expect(english('Республикалық ғылыми жобалар байқауында 1-орын, физика')).toBe('1st place, National Physics Research Project Competition')
  expect(english('Футболмен 6 жыл айналысамын')).toBe('Football, 6 years')
  expect(english('Алматы қаласының чемпионаты, бокс, күміс медаль')).toBe('Silver medal, City Boxing Championship, Almaty')
})

test('занятие: роль, где и сколько', () => {
  expect(describe('Капитан школьной команды по баскетболу')).toMatchObject({
    en: 'Captain of the school basketball team',
    kind: 'activity',
    level: 'school',
  })
  expect(english('Капитан сборной школы по футболу')).toBe('Captain of the school football team')
  expect(english('Волонтёр в приюте для животных, 2 года')).toBe('Volunteer at an animal shelter, 2 years')
  expect(english('Президент дебатного клуба')).toBe('President of the debate club')
  expect(english('Основала клуб английского языка в 10 классе')).toBe('Founder of the English club, grade 10')
  expect(english('Занимаюсь футболом 5 лет')).toBe('Football, 5 years')
  expect(english('Кружок робототехники, 3 часа в неделю')).toBe('Robotics club, 3 hours per week')
  expect(english('Волонтёр Красного Полумесяца, 2023–2025')).toBe('Volunteer at the Red Crescent, 2023–2025')
  expect(english('Волонтёр в детском доме в Алматы')).toBe("Volunteer at a children's home, Almaty")
  expect(english('Участвовал в волонтёрстве')).toBe('Volunteer')
  expect(english('Участвовала волонтёром на областной олимпиаде')).toBe('Volunteer at the Regional Olympiad')
})

test('участие и волонтёрство на олимпиаде — это занятие, а не награда', () => {
  expect(describe('Участник областной олимпиады по биологии')).toMatchObject({
    en: 'Participant, Regional Biology Olympiad',
    kind: 'activity',
    level: 'regional',
  })
  expect(describe('Волонтёр на городской олимпиаде по истории')).toMatchObject({
    en: 'Volunteer at the City History Olympiad',
    kind: 'activity',
  })
})

test('спортивные разряды, школы искусств и свои проекты', () => {
  expect(describe('КМС по дзюдо')).toMatchObject({ en: 'Candidate Master of Sport in judo', kind: 'honor' })
  expect(english('1 разряд по плаванию')).toBe('1st sports rank in swimming')
  expect(english('Окончила музыкальную школу по классу фортепиано')).toBe('Graduate of a music school (piano)')
  expect(english('Музыкальная школа, домбра, 7 лет')).toBe('Music school (dombra), 7 years')
  expect(english('Создала приложение для изучения казахского языка')).toBe('Creator of the Kazakh language app')
  expect(english('Организовал школьный благотворительный концерт')).toBe('Organizer of the school charity concert')
  expect(english('Стажировка в IT-компании')).toBe('Intern at an IT company')
  expect(english('Староста класса 3 года')).toBe('Class president, 3 years')
  expect(english('Волонтёр на EXPO')).toBe('Volunteer at EXPO')
})

test('известные олимпиады называются своим именем', () => {
  expect(describe('Жаутыковская олимпиада, бронзовая медаль по физике, 2026')).toMatchObject({
    en: 'Bronze medal, International Zhautykov Olympiad in Physics, 2026',
    level: 'international',
  })
  expect(describe('IZhO, бронза, физика')).toMatchObject({ en: 'Bronze medal, International Zhautykov Olympiad in Physics', level: 'international' })
  expect(english('Математическая олимпиада «Кенгуру», 1 место')).toBe('1st place, Math Kangaroo')
  expect(english('Участница международной конференции МООН')).toBe('Participant, International Model UN Conference')
})

test('непонятое слово: английский текст человек пишет сам, а вид и уровень всё равно угадываются', () => {
  expect(describe('2 место на областном конкурсе «Жас ғалым»')).toMatchObject({ en: '', kind: 'honor', level: 'regional' })
  expect(describe('Помогаю бабушкам переходить дорогу')).toMatchObject({ en: '', kind: 'activity', level: null })
  expect(describe('Физика, химия, биология')).toMatchObject({ en: '' })
  expect(describe('')).toMatchObject({ en: '', kind: 'activity', level: null })
})

test('название латиницей остаётся как есть', () => {
  expect(english('1 место на хакатоне nFactorial')).toBe('1st place, nFactorial Hackathon')
  expect(english('Основатель IT-клуба')).toBe('Founder of the IT club')
})

test('то, что уже написано по-английски, не меняется', () => {
  expect(describe('  1st place, Regional Math Olympiad ')).toMatchObject({
    text: '1st place, Regional Math Olympiad',
    en: '1st place, Regional Math Olympiad',
    kind: 'honor',
    level: 'regional',
  })
  expect(describe('Volunteer at a hospital')).toMatchObject({ kind: 'activity', level: null })
  expect(describe('Won an international robotics contest')).toMatchObject({ kind: 'honor', level: 'international' })
})

test('из двух уровней берётся высший, «школьники» уровнем не считаются', () => {
  expect(describe('Победитель школьного и областного этапа олимпиады').level).toBe('regional')
  expect(describe('Призёр олимпиады среди школьников').level).toBeNull()
})

test('в английской строке не бывает кириллицы', () => {
  for (const text of ['Волонтёр', 'Занимаюсь домброй 6 лет', 'Лауреат международного фестиваля', 'Грамота', 'Редактор школьной газеты'])
    expect(english(text)).toMatch(/^[\x20-\x7E–]+$/)
})
