import type { Grant, UniversityCard } from '../api/client'
import { essayParts } from './essay'
import { createStore } from './store'

/** Письмо пишет человек: сайт задаёт вопросы, складывает ответы по порядку и ищет слабые места. */
export type Question = 'why' | 'roots' | 'proof' | 'here' | 'future' | 'studies' | 'moment' | 'change' | 'now'
export type LetterKind = 'letter' | 'ucas' | 'common_app'

/** Из каких ответов складывается каждая часть. У UCAS их три, как в самой анкете. Откуда порядок — docs/14-letters.md. */
export const PLANS: Record<LetterKind, Question[][]> = {
  letter: [['why', 'roots', 'proof', 'here', 'future']],
  ucas: [['why', 'roots', 'future'], ['studies'], ['proof']],
  common_app: [['moment', 'change', 'now']],
}

type Target = { uni?: Pick<UniversityCard, 'id' | 'application_system'>; grant?: Pick<Grant, 'slug'> }
export const kindOf = ({ uni }: Target): LetterKind =>
  uni?.application_system === 'ucas' || uni?.application_system === 'common_app' ? uni.application_system : 'letter'

const texts = (raw: unknown): Record<string, string> =>
  raw && typeof raw === 'object' && !Array.isArray(raw)
    ? Object.fromEntries(Object.entries(raw).filter((pair): pair is [string, string] => typeof pair[1] === 'string'))
    : {}

/** Ответы на вопросы письма и опорные слова к собеседованию. Лежат только в браузере. */
export const letters = createStore('uniscout.letters', texts)
export const interview = createStore('uniscout.interview', texts)

/** Четыре ответа годятся для всех писем, меняется один. Гранты Казахстана пишут не на английском, у них свои ответы. */
export const answerKey = (question: Question, target: string, english: boolean) =>
  question === 'here' ? `here:${target}` : english ? question : `${question}:local`

type Read = (question: Question) => string

export const assemble = (kind: LetterKind, read: Read): string[] =>
  PLANS[kind].map((part) => part.map((question) => read(question).trim()).filter(Boolean).join('\n\n'))

export function readyShare(kind: LetterKind, read: Read): { done: number; total: number } {
  const all = PLANS[kind].flat()
  return { done: all.filter((question) => read(question).trim()).length, total: all.length }
}

export interface LetterNote {
  id: 'cliche' | 'long' | 'same' | 'dry' | 'noName'
  value?: string
}

const CLICHES = [
  /\bsince (?:my )?(?:early )?childhood\b/i, /\bever since i was\b/i, /\bfrom (?:a|an) (?:very |early |young )*(?:young )?age\b/i, /\bi have always (?:dreamed|dreamt|wanted|been)\b/i,
  /\b(?:always|truly|deeply|very) passionate\b/i, /\bpassionate about\b/i, /\bdream come true\b/i, /\bin today['’]s (?:modern )?world\b/i, /\bin conclusion\b/i, /\bhard-?working\b/i,
  /\bthink outside the box\b/i, /\bone of the best universities\b/i, /\bprestigious\b/i, /\bfast learner\b/i,
]
// \b не понимает кириллицу, поэтому границы слова проверяем сами. Без (?<!…): iPhone до iOS 16.4 такую страницу не откроет
const CLICHES_LOCAL = [
  'с (?:самого )?детства', 'всегда мечтал[аи]?', 'мечта всей (?:моей )?жизни', 'целеустремл[её]нн\\p{L}*', 'коммуникабельн\\p{L}*', 'в современном мире', 'престижн\\p{L}*',
  'бала кезімнен', 'бала күнімнен', 'қазіргі заманда',
].map((phrase) => new RegExp(`(?:^|[^\\p{L}])(${phrase})(?!\\p{L})`, 'iu'))
const LONG = 35 // слов: такое предложение вслух на одном дыхании не прочитать
const DRY_FROM = 40
const NAME_FROM = 60

const words = (text: string) => text.match(/\S+/g) ?? []

/** Советы, а не ошибки: ни один не мешает отправить письмо. */
export function letterNotes(text: string, { english, names }: { english: boolean; names?: string[] }): LetterNote[] {
  const notes: LetterNote[] = []
  const all = words(text)
  for (const phrase of english ? CLICHES : CLICHES_LOCAL) {
    const found = text.match(phrase)
    if (found) notes.push({ id: 'cliche', value: found[1] ?? found[0] })
  }
  const sentences = text.replace(/([.!?])\s+/g, '$1\n').split(/\n+/).map((one) => one.trim()).filter(Boolean)
  const long = sentences.find((one) => words(one).length > LONG)
  if (long) notes.push({ id: 'long', value: words(long).slice(0, 5).join(' ') })
  if (english && sentences.length >= 5 && sentences.filter((one) => /^I\b/.test(one)).length > sentences.length / 2) notes.push({ id: 'same' })
  if (all.length >= DRY_FROM && !/\d/.test(text)) notes.push({ id: 'dry' })
  const low = text.toLowerCase()
  if (names?.length && all.length >= NAME_FROM && !names.some((name) => low.includes(name.toLowerCase()))) notes.push({ id: 'noName', value: names[0] })
  return notes
}

/** Письмо у нескольких вузов бывает общим: у Common App и UCAS один текст на всех. */
export const letterKey = (target: Target) => essayParts(target)[0].key.replace(/^ucas:1$/, 'ucas')

/** Примеры на английском: письмо тоже на английском. Они выдуманы, и страница об этом говорит. */
export const EXAMPLES: Record<Question, [weak: string, strong: string]> = {
  why: ['I am passionate about economics and want to study it.', 'I want to study economics to find out why bread costs twice as much in my village as in the city.'],
  roots: ['I have loved computers since childhood.', 'In 2024 our school timetable kept clashing, so I wrote a small program that found free rooms.'],
  proof: ['I took part in many olympiads and projects.', 'I came second in the regional physics olympiad in 2025 and then ran a weekly club for 12 younger students.'],
  here: ['Your university is prestigious and has great professors.', 'Your second-year course on water systems covers the same problem I measured in our river.'],
  future: ['I want to be successful and help my country.', 'I plan to work on irrigation in the Kyzylorda region, where farmers still open the gates by hand.'],
  studies: ['I have good grades in maths and physics.', 'Proving one theorem in three ways taught me to check an idea before I trust it.'],
  moment: ['Moving to a new school was very difficult for me.', 'On my first day at the new school I answered in Kazakh, and the whole class turned around.'],
  change: ['This experience made me stronger.', 'Before, I waited until I was sure. After that day I began to ask the question first.'],
  now: ['Now I am a confident person.', 'Last spring I started a language table at lunch, and nine people came back every week.'],
}

/** Вопросы собеседования звучат на английском, страница показывает рядом перевод. */
export const INTERVIEW = {
  self: 'Tell us about yourself.',
  subject: 'Why do you want to study this subject?',
  uni: 'Why do you want to study at our university?',
  strengths: 'What would you bring to our university?',
  challenge: 'Tell us about a time you overcame a challenge.',
  future: 'Where do you see yourself in ten years?',
  ask: 'Do you have any questions for us?',
} as const
export type InterviewId = keyof typeof INTERVIEW
export const ANSWER_TIME = 90 // секунд
