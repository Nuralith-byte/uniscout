import { describe, opening, type Achievement } from './achievement'
import { findDates } from './dates'
import type { Form } from './form'
import type { Profile } from './profile'

/** Что агент понял из рассказа о себе. Сохраняется это только после того, как человек проверит. */
export interface Understood {
  scores: Partial<Pick<Profile, 'sat' | 'ielts' | 'unt' | 'gpa' | 'budget'>>
  exams: string[] // экзамены, которым на сайте нет отдельного поля: «TOEFL 95»
  ieltsDate: string | null
  achievements: Achievement[]
  skipped: string[] // не взял: планы, невозможные баллы, слова о себе
}

type ScoreKey = keyof Understood['scores']
interface Token {
  word: string
  start: number
  end: number
}

// «*» — любое окончание, «|» — другие написания, несколько слов подряд пишутся через пробел
const EXAMS: { key?: ScoreKey; label: string; names: string; valid: (n: number) => boolean }[] = [
  { key: 'ielts', label: 'IELTS', names: 'ielts|ielst|айлтс|иелтс|айелтс|аилтс', valid: (n) => n >= 1 && n <= 9 && n % 0.5 === 0 },
  { key: 'sat', label: 'SAT', names: 'sat|сат', valid: (n) => n >= 400 && n <= 1600 && n % 10 === 0 },
  { key: 'unt', label: 'ЕНТ', names: 'ент|ұбт|убт|unt|ent', valid: (n) => n >= 1 && n <= 140 && Number.isInteger(n) },
  { key: 'gpa', label: 'GPA', names: 'gpa|гпа|средн* балл* аттестат*|средн* балл*|ср балл*|ср . балл*|орташа бал*|аттестат*', valid: (n) => n >= 1 && n <= 100 },
  { label: 'TOEFL', names: 'toefl ibt|toefl|тоефл|тойфл|тофл', valid: (n) => n >= 1 && n <= 120 },
  { label: 'ACT', names: 'act', valid: (n) => n >= 1 && n <= 36 },
  { label: 'NUET', names: 'nuet|нуэт|нует', valid: (n) => n >= 1 && n <= 240 },
  { label: 'TOPIK', names: 'topik|топик', valid: (n) => n >= 1 && n <= 6 },
  { label: 'HSK', names: 'hsk', valid: (n) => n >= 1 && n <= 9 },
  { label: 'Duolingo', names: 'duolingo|дуолинго', valid: (n) => n >= 10 && n <= 160 },
]

const list = (stems: string) => {
  const all = stems.split('|')
  return (word = '') => all.some((stem) => (stem.endsWith('*') ? word.startsWith(stem.slice(0, -1)) : word === stem))
}

// Слова между названием экзамена и баллом, которые ничего не меняют
const isGap = list(
  ':|=|–|—|-|(|балл*|бал*|ұпай*|результат*|общ*|overall|total|score*|band|сдал*|сдава*|получил*|набрал*|на|по|в|с|за|это|мой|моя|у|меня|is|was|got|of|my|алдым|тапсырдым|жинадым|менің',
)
const isJoin = list(',|и|and|және')
const isUnit = list('балл*|ұпай*|point*|уров*|level|деңгей*|band')
// Слова между экзаменом и его датой: «IELTS 6.5 (сдан 12 марта)»
const isDateGap = list(',|:|(|–|—|-|от|в|на|дата|сдал*|сдан*|сдава*|получ*|on|in|date*|taken|күні|тапсырдым|алдым')
const isPlan = list(
  'планир*|собира*|хочу|хотел*|буду|будет|сдаю|сдам|цель|нуж*|готовл*|пересда*|мечта*|надо|не|нет|жоспар*|қалаймын|керек|тапсырам*|дайындал*|жоқ|target|plan*|aim*|want*|will|goal|need*|taking|retak*|no|not',
)
const isLink = list('сдать|сдавать|получить|набрать|взять|к|ко|скоро|еще|пока|тапсыру*|to|take|get|the|и|мне|мой')
const isSection = list('math|матем*|ebrw|reading|writing|listening|speaking|чтени*|письм*|l|r|w|s')
const isTotal = list('overall|total|общ*|итог*|жалпы')
const isFiller = list(
  'привет*|здравствуй*|добр*|день|вечер|сәлем*|салам*|ассалам*|алейкум|hello|hi|я|и|а|но|есть|имею|еще|также|уже|недавно|перв*|втор*|попытк*|раза|сдал*|сдан*|сдавал*|получил*|набрал*|мой|моя|мои|мое|у|меня|на|по|в|с|из|за|это|балл*|бал|балы*|результат*|экзамен*|тест*|мен|менің|және|алдым|тапсырдым|жинадым|бар|емтихан*|i|my|the|and|have|took|got|scored|score*|exam*',
)
const ABOUT_ME =
  /^(я\s+)?(меня зовут|мне \d|учусь|живу|хочу|хотел|мечтаю|планирую|собираюсь|нужен|нужна|нужно|ищу|я из|мен[іi]ң атым|мен .*оқимын|жасым|қалаймын|маған|my name|i am \d|i'm \d|i study|i live|i want|i plan)/i

const isNumber = (word = '') => /^\d/.test(word)
const toNumber = (word: string) => Number(word.replace(',', '.'))

const tokenize = (text: string): Token[] =>
  [...text.matchAll(/\d+(?:[.,]\d{1,2}(?!\d))?|\p{L}+|\S/gu)].map((found) => ({
    word: found[0].toLowerCase().replaceAll('ё', 'е'),
    start: found.index,
    end: found.index + found[0].length,
  }))

/** Сколько слов занимает название, если оно начинается здесь. */
function nameLength(tokens: Token[], at: number, names: string): number {
  const matches = names.split('|').filter((name) => name.split(' ').every((stem, shift) => list(stem)(tokens[at + shift]?.word)))
  return Math.max(0, ...matches.map((name) => name.split(' ').length))
}

/** «1. », «• », «- » в начале строки и точка в конце — это оформление списка, а не текст. */
const tidy = (text: string) => text.replace(/^[\s,.:;!?)–—\-+/&]+|[\s,.:;!?(–—\-+/&]+$/gu, '')

function sentences(text: string): string[] {
  const found: string[] = []
  for (const raw of text.split(/[\n;•●▪·]+/)) {
    const line = raw.replace(/^\s*(?:[-–—*+]|\d{1,2}[.)])\s+/, '')
    let start = 0
    for (const stop of line.matchAll(/[.!?…]+\s+(?=\p{Lu}|\d)/gu)) {
      if (/(^|[\s(])(г|гг|ж|им|обл|респ|ул|шк|кл|ср|др|пр|д|п|т)$/i.test(line.slice(start, stop.index))) continue
      found.push(line.slice(start, stop.index))
      start = stop.index + stop[0].length
    }
    found.push(line.slice(start))
  }
  return found
}

/** «10 000», «12,500», «15 тыс»: сумма может занимать несколько слов. */
function readBudget(tokens: Token[], at: number): { amount: number | null; end: number } | null {
  const isBefore = list(':|=|–|—|-|$|до|около|примерно|максимум|в|на|год|up|to|max|is|about|my|дейін|шамамен')
  let place = at + 1
  while (isBefore(tokens[place]?.word)) place++
  if (!isNumber(tokens[place]?.word)) return null
  const dollarFirst = tokens[place - 1].word === '$'
  let digits = tokens[place++].word
  for (;;) {
    const gap = [',', '.'].includes(tokens[place]?.word) ? 1 : 0
    if (!/^\d{3}$/.test(tokens[place + gap]?.word ?? '')) break
    digits += tokens[place + gap].word
    place += gap + 1
  }
  let amount = toNumber(digits)
  if (list('тыс*|k|к|мың*|thousand')(tokens[place]?.word)) {
    amount *= 1000
    place++
    if (tokens[place]?.word === '.') place++
  }
  const dollars = dollarFirst || list('$|usd|долл*|dollar*')(tokens[place]?.word)
  const other = !dollars && list('млн*|тенге|тг|kzt|₸|€|евро|eur*|руб*|£|миллион*|million*')(tokens[place]?.word)
  if (dollars && !dollarFirst) place++
  while (list('в|год|per|a|year|жылына')(tokens[place]?.word)) place++
  const isReal = amount === 0 || (amount >= 100 && amount <= 80_000)
  return { amount: isReal && !other ? amount : null, end: tokens[place - 1].end }
}

function readSentence(text: string, out: Understood): void {
  const tokens = tokenize(text)
  const dates = findDates(text)
  const isInDate = (token: Token) => dates.some(({ start, end }) => token.start >= start && token.end <= end)
  const cuts: [number, number][] = [] // что уже разобрано, в знаках от начала
  const isCut = (token?: Token) => !token || cuts.some(([from, to]) => token.start >= from && token.start < to)
  /** Откладывает всю часть между запятыми: там план или невозможный балл. */
  const skip = (at: number) => {
    let from = at
    let to = at
    while (from > 0 && tokens[from - 1].word !== ',' && !isCut(tokens[from - 1])) from--
    while (to < tokens.length - 1 && tokens[to + 1].word !== ',' && !isCut(tokens[to + 1])) to++
    cuts.push([tokens[from].start, tokens[to].end])
    out.skipped.push(tidy(text.slice(tokens[from].start, tokens[to].end)))
  }

  for (let at = 0; at < tokens.length; at++) {
    if (isCut(tokens[at])) continue
    if (list('бюджет*|budget|қаражат*')(tokens[at].word)) {
      const budget = readBudget(tokens, at)
      if (!budget) continue
      if (budget.amount === null) skip(at)
      else {
        out.scores.budget = budget.amount
        cuts.push([tokens[at].start, budget.end])
      }
      continue
    }

    const exam = EXAMS.find(({ names }) => nameLength(tokens, at, names))
    if (!exam) continue
    const next = at + nameLength(tokens, at, exam.names)

    let before = at - 1
    while (!isCut(tokens[before]) && (isLink(tokens[before].word) || isGap(tokens[before].word)) && !isPlan(tokens[before].word)) before--
    const planned = (!isCut(tokens[before]) && isPlan(tokens[before].word)) || isPlan(tokens[next]?.word) || isPlan(tokens[next + 1]?.word)

    // Балл стоит после названия или перед ним: «IELTS 6.5», «118/140 на ЕНТ»
    let right = next
    const isPassed = (place: number) => {
      const [word, next, after] = [0, 1, 2].map((shift) => tokens[place + shift]?.word)
      if (isGap(word) || isInDate(tokens[place])) return true
      // «сдал SAT и получил 1400», «сдавал SAT, 1400 баллов», но не «сдал IELTS, 7 лет занимаюсь футболом»
      const isScore = isNumber(next) && exam.valid(toNumber(next)) && (!after || after === ',' || isUnit(after) || isGap(after))
      return isJoin(word) && (isGap(next) || isScore)
    }
    while (right < tokens.length && isPassed(right)) right++
    const onlyDate = tokens.slice(next, right).some(isInDate) // «IELTS 7 марта сдаю»: есть день, а балла нет
    // Разбивка по частям: нужен общий балл, а не первый попавшийся
    if (isSection(tokens[right]?.word)) {
      const total = tokens.findIndex(({ word }, one) => one > right && isTotal(word) && isNumber(tokens[one + 1]?.word))
      if (total > 0) right = total + 1
    }
    let left = at - 1
    while (!isCut(tokens[left]) && isGap(tokens[left].word)) left--
    const slashLeft = !isCut(tokens[left - 2]) && tokens[left - 1]?.word === '/' && isNumber(tokens[left - 2].word)
    const places = [right, slashLeft ? left - 2 : left].filter((place) => !isCut(tokens[place]) && isNumber(tokens[place].word))
    const place = places.find((one) => exam.valid(toNumber(tokens[one].word)) && !isInDate(tokens[one]))

    if (planned || place === undefined) {
      if (planned || onlyDate || places.length || (isSection(tokens[right]?.word) && isNumber(tokens[right + 1]?.word))) skip(at)
      continue
    }

    const value = toNumber(tokens[place].word)
    let last = place
    let scale: number | null = null
    if (['/', 'из'].includes(tokens[last + 1]?.word) && isNumber(tokens[last + 2]?.word)) {
      scale = toNumber(tokens[last + 2].word)
      last += 2
    }
    if (isUnit(tokens[last + 1]?.word)) last++

    // Аттестат в Казахстане пятибалльный. Другую шкалу не пересчитываем, а оставляем как есть
    const isLocalGpa = scale === 5 || (scale === null && value <= 5 && (value > 4 || !/^(gpa|гпа)$/.test(tokens[at].word)))
    if (exam.key && (exam.key !== 'gpa' || (isLocalGpa && value >= 2))) out.scores[exam.key] = value
    else {
      const range = text.slice(tokens[place].start, tokens[last].end).match(/^[\d.,]+\s*\/\s*[\d.,]+/)
      out.exams.push(`${exam.label} ${range && exam.key === 'gpa' ? range[0].replaceAll(' ', '') : tokens[place].word.replace(',', '.')}`)
    }

    // За баллом бывает разбивка в скобках: «6.5 (L 7, R 6)»
    const start = Math.min(tokens[at].start, tokens[place].start)
    let end = Math.max(tokens[next - 1].end, tokens[last].end)
    end += text.slice(end).match(/^\s*\([^()]*\)/)?.[0].length ?? 0
    // Дата экзамена стоит рядом: «6.5 от 12 марта 2026», «12.03.2026 сдал IELTS на 6.5»
    const isNear = (from: number, to: number) => tokens.every((token) => token.end <= from || token.start >= to || (isDateGap(token.word) && !isCut(token)))
    const isLast = (place: number) => /^\s*([,;.)]|$)/.test(text.slice(place)) // после запятой дата может начинать уже новое достижение
    const date = dates.find((one) => {
      if (one.start >= start) return one.end <= end || (isNear(end, one.start) && (isLast(one.end) || !text.slice(end, one.start).includes(',')))
      return !cuts.some(([from, to]) => one.start < to && one.end > from) && isNear(one.end, start) && !text.slice(one.end, start).includes(',')
    })
    if (date?.iso && exam.key === 'ielts') out.ieltsDate = date.iso
    cuts.push([Math.min(start, date?.start ?? start), Math.max(end, date?.end ?? end)])
    at = Math.max(at, last, next - 1)
  }

  // Всё, что осталось между разобранными кусками, — достижения
  let start = 0
  for (const [from, to] of [...cuts.sort((a, b) => a[0] - b[0]), [text.length, text.length]]) {
    addAchievements(tidy(text.slice(start, from)), out)
    start = Math.max(start, to)
  }
}

/** В списке каждое достижение стоит отдельной строкой. Названия вроде iOS не трогаем. */
const capital = (text: string) => text.replace(/^\p{Ll}(?=[\p{Ll}\s])/u, (letter) => letter.toUpperCase())

function addAchievements(text: string, out: Understood): void {
  const tokens = tokenize(text)
  const dates = findDates(text)
  const isInDate = (token: Token) => dates.some(({ start, end }) => token.start >= start && token.end <= end)
  const isEmpty = ({ word }: Token) => isFiller(word) || !/[\p{L}\d]/u.test(word)
  if (tokens.every(isEmpty)) return
  const isExam = (at: number) => EXAMS.some(({ names }) => nameLength(tokens, at, names))
  const onlyExam = tokens.every((token, at) => isEmpty(token) || isGap(token.word) || isInDate(token) || isNumber(token.word) || isExam(at))
  if (onlyExam || ABOUT_ME.test(text)) {
    out.skipped.push(text)
    return
  }
  // Запятая делит достижения, только если дальше начинается новая награда или роль
  const pieces: string[] = []
  let started = false
  for (const piece of text.split(/,(?!\d)\s*/)) {
    const starts = opening(piece)
    if (pieces.length && !(started && starts)) pieces[pieces.length - 1] += `, ${piece}`
    else pieces.push(piece)
    started ||= starts
  }
  for (const piece of pieces.map(tidy)) {
    const known = out.achievements.some((one) => one.text.toLowerCase() === piece.toLowerCase())
    if (piece && !known) out.achievements.push(describe(capital(piece)))
  }
}

/** Добавляет понятое к тому, что человек уже рассказал. Новый балл заменяет старый, достижения не повторяются. */
export function takeIn(found: Understood, me: Profile, form: Form): { me: Profile; form: Form } {
  const known = new Set(me.achievements.map((one) => one.text.toLowerCase()))
  const added = found.achievements.filter((one) => !known.has(one.text.toLowerCase()))
  const name = (exam: string) => exam.split(' ')[0]
  const kept = form.exams.split(',').map((exam) => exam.trim()).filter((exam) => exam && !found.exams.some((one) => name(one) === name(exam)))
  // Дата относится к своему сертификату: новый балл без даты старую дату не наследует
  const sameIelts = found.scores.ielts === undefined || found.scores.ielts === me.ielts
  return {
    me: { ...me, ...found.scores, achievements: [...me.achievements, ...added] },
    form: { ...form, exams: [...kept, ...found.exams].join(', '), ieltsDate: found.ieltsDate ?? (sameIelts ? form.ieltsDate : '') },
  }
}

export function understand(text: string): Understood {
  const out: Understood = { scores: {}, exams: [], ieltsDate: null, achievements: [], skipped: [] }
  for (const sentence of sentences(text)) readSentence(sentence, out)
  return out
}
