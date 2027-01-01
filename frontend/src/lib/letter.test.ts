import { expect, test } from 'vitest'
import { answerKey, assemble, kindOf, letterNotes, PLANS, readyShare } from './letter'

const uni = (application_system: string | null) => ({ uni: { id: 7, application_system } })

test('вопросы зависят от того, куда письмо: Common App ждёт историю, UCAS три ответа, остальные мотивацию', () => {
  expect(kindOf(uni('common_app'))).toBe('common_app')
  expect(kindOf(uni('ucas'))).toBe('ucas')
  expect(kindOf(uni('direct'))).toBe('letter')
  expect(kindOf({ grant: { slug: 'gks' } })).toBe('letter')
  expect(kindOf({})).toBe('letter')
  expect(PLANS.ucas).toHaveLength(3)
  // Письма Common App и UCAS получают все вузы сразу, поэтому «почему именно сюда» там не спрашиваем
  expect([...PLANS.ucas, ...PLANS.common_app].flat()).not.toContain('here')
})

test('«почему именно сюда» своё у каждой заявки, остальные ответы общие, а казахстанские гранты пишут на своём языке', () => {
  expect(answerKey('here', 'uni:7', true)).toBe('here:uni:7')
  expect(answerKey('why', 'uni:7', true)).toBe('why')
  expect(answerKey('why', 'grant:serpin', false)).toBe('why:local')
})

test('черновик складывается из ответов по порядку, пустые пропускаются', () => {
  const answers: Record<string, string> = { why: ' I want to study economics. ', proof: 'I ran a shop.', here: '', future: 'I will return.' }
  expect(assemble('letter', (question) => answers[question] ?? '')).toEqual(['I want to study economics.\n\nI ran a shop.\n\nI will return.'])
  expect(assemble('ucas', (question) => answers[question] ?? '')).toEqual(['I want to study economics.\n\nI will return.', '', 'I ran a shop.'])
})

test('доля ответов', () => {
  expect(readyShare('letter', () => '')).toEqual({ done: 0, total: 5 })
  expect(readyShare('letter', (question) => (question === 'why' ? 'Yes' : ' '))).toEqual({ done: 1, total: 5 })
})

const ids = (text: string, more = {}) => letterNotes(text, { english: true, ...more }).map((note) => note.id)

test('шаблонные фразы находятся и показываются так, как написаны', () => {
  expect(letterNotes('In 2024 I have always dreamed of medicine.', { english: true })).toEqual([{ id: 'cliche', value: 'I have always dreamed' }])
  expect(letterNotes('Я с детства мечтаю стать врачом, мне 17.', { english: false })).toEqual([{ id: 'cliche', value: 'с детства' }])
  // «passionately» и «passion fruit» — не «passionate about»
  expect(ids('We sold 40 passion fruits and argued passionately.')).toEqual([])
})

test('длинное предложение, письмо без цифр и слишком много «I»', () => {
  const long = `In 2024 ${'we measured the river and wrote it down '.repeat(5)}again.`
  expect(letterNotes(long, { english: true })).toEqual([{ id: 'long', value: 'In 2024 we measured the' }])
  const plain = 'The river near our school was dirty. We measured it every week and told the town. ' + 'Then the town cleaned it and we kept measuring. '.repeat(3)
  expect(ids(plain)).toEqual(['dry'])
  expect(ids('I won in 2024. I built a robot. I taught maths. I read books. We went home.')).toEqual(['same'])
})

test('на короткий текст советы не сыплются', () => {
  expect(ids('')).toEqual([])
  expect(ids('I like physics.')).toEqual([])
})

test('письмо в один вуз должно его называть, но спрашиваем об этом, когда письмо уже написано', () => {
  const text = 'The lab tests bridges in 2 ways. '.repeat(12)
  const target = { names: ['Seoul National University', 'SNU'] }
  expect(letterNotes(text, { english: true, ...target })).toEqual([{ id: 'noName', value: 'Seoul National University' }])
  expect(ids(`${text} That is why SNU.`, target)).toEqual([])
  expect(ids('The lab tests bridges in 2 ways.', target)).toEqual([])
})
