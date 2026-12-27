/** Достижение из рассказа о себе: как написал человек и как это назвать в анкете на английском. */
export const LEVELS = ['school', 'regional', 'national', 'international'] as const
export type Level = (typeof LEVELS)[number]

export interface Achievement {
  text: string
  en: string // пусто — перевести должен сам человек
  kind: 'honor' | 'activity'
  level: Level | null
}

// Словарь: «*» — любое окончание, «|» — другие варианты того же слова. Буква ё пишется как е.
const AWARDS = {
  'победит*|победил*|победа|жеңімпаз*': 'Winner',
  'призер*|призов* мест*|жүлдегер*|жүлдел* орын*': 'Prize winner',
  'чемпион|чемпионка|чемпионы|чемпионом|чемпионкой|чемпионы*|чемпионым*|чемпионат* жеңімпаз*': 'Champion',
  'финалист*': 'Finalist',
  'полуфиналист*': 'Semi-finalist',
  'лауреат*': 'Laureate',
  'золот* медал*|золото|алтын медал*': 'Gold medal',
  'серебр* медал*|серебро|күміс медал*': 'Silver medal',
  'бронзов* медал*|бронза|қола медал*': 'Bronze medal',
  'гран при|бас жүлде*': 'Grand Prix',
  'кмс|кандидат* в мастера спорта|спорт шеберіне кандидат*|спорт шеберіне үміткер*': 'Candidate Master of Sport',
  'мастер* спорта|спорт шебері': 'Master of Sport',
  'черн* пояс*|қара белбеу*': 'Black belt',
  'лучш* спикер*|үздік спикер*': 'Best speaker',
  'лучш* ученик* года|лучш* ученик*|жыл оқушысы|үздік оқушы*': 'Student of the Year',
  'стипендиат*|шәкіртақы иегер*': 'Scholarship holder',
  'диплом*': 'Diploma',
  'грамот* за отличн* уч*': 'Certificate of merit for academic excellence',
  'грамот*|похвальн* лист*|похвальн* грамот*|мақтау қағаз*|мақтау грамота*': 'Certificate of merit',
  'благодар* письм*|благодарность|алғыс хат*': 'Letter of appreciation',
  'сертификат*': 'Certificate',
}

const WHOLE = {
  'алтын белг*|знак* алтын белг*': 'Altyn Belgi, national award for top school graduates',
  'аттестат* с отлич*|красн* аттестат*|красн* диплом*|үздік аттестат*': 'School diploma with honors',
}

const LEVEL_WORDS: Record<Level, Record<string, string>> = {
  school: { 'школьн*|внутришкольн*|школы|мектеп*|мектеб*': 'School' },
  regional: {
    'районн*|район*|аудан*': 'District',
    'городск*|города|қалалық*|қала|қаласының': 'City',
    'областн*|област*|облыс*': 'Regional',
  },
  national: { 'республик*|национальн*|казахстан*|қазақстан*|ұлттық*|рк|қр': 'National' },
  international: {
    'международн*|халықаралық*': 'International',
    'всемирн*|миров*|дүниежүзілік*': 'World',
    'азиатск*|азии|азия*': 'Asian',
  },
}

// У этих событий своё имя: предмет пишется после него
const NAMED: Record<string, string> = {
  'жаутыковск* олимпиад*|олимпиад* жаутыков*|жәутіков* олимпиада*|izho|ижо': 'International Zhautykov Olympiad',
  'imo': 'International Mathematical Olympiad',
  'ipho': 'International Physics Olympiad',
  'icho': 'International Chemistry Olympiad',
  'ibo': 'International Biology Olympiad',
  'ioi': 'International Olympiad in Informatics',
}

const EVENTS = {
  'олимпиад*': 'Olympiad',
  'конкурс*|соревновани*|жарыс*': 'Competition',
  'байқау*': 'Contest',
  'конкурс* научн* проект*|научн* проект*|ғылыми жоба* байқау*|ғылыми жоба*': 'Research Project Competition',
  'чемпионат*|первенств*': 'Championship',
  'турнир*': 'Tournament',
  'кубок*|кубк*': 'Cup',
  'хакатон*': 'Hackathon',
  'конференци*': 'Conference',
  'спартакиад*': 'Sports Games',
  'фестивал*': 'Festival',
  'марафон*': 'Marathon',
  'модел* оон|моон|бұұ модел*|model un|mun': 'Model UN',
  'конференци* модел* оон|конференци* моон': 'Model UN Conference',
  'математич* олимпиад* кенгуру|олимпиад* кенгуру|конкурс* кенгуру|кенгуру': 'Math Kangaroo',
}

const SUBJECTS = {
  'математик*|математич*': 'mathematics',
  'физик*': 'physics',
  'хими*': 'chemistry',
  'биолог*': 'biology',
  'информатик*': 'computer science',
  'программирован*|бағдарламала*': 'programming',
  'робототехник*|робототехн*': 'robotics',
  'истори*|тарих*': 'history',
  'географ*': 'geography',
  'английск* язык*|английск*|ағылшын тіл*|ағылшын*': 'English',
  'казахск* язык*|қазақ тіл*': 'Kazakh language',
  'русск* язык*|орыс тіл*': 'Russian language',
  'литератур*|әдебиет*': 'literature',
  'экономик*': 'economics',
  'прав*|құқық*': 'law',
  'астроном*': 'astronomy',
  'эколог*': 'ecology',
  'искусственн* интеллект*|жасанды интеллект*': 'artificial intelligence',
  'дебат*|пікірсайыс*': 'debate',
  'шахмат*': 'chess',
  'шашк*|дойбы*': 'checkers',
  'тогыз кумалак*|тогызкумалак*|тоғызқұмалақ*|тоғыз құмалақ*': 'togyzkumalak',
  'баскетбол*': 'basketball',
  'футбол*': 'football',
  'волейбол*': 'volleyball',
  'теннис*': 'tennis',
  'настольн* теннис*|үстел теннис*': 'table tennis',
  'плаван*|жүзу*': 'swimming',
  'бокс*': 'boxing',
  'борьб*|күрес*': 'wrestling',
  'қазақ күрес*|казакша курес*': 'Kazakh wrestling',
  'дзюдо*': 'judo',
  'карате*|каратэ*': 'karate',
  'таеквондо*|таэквондо*|тхэквондо*': 'taekwondo',
  'легк* атлетик*|жеңіл атлетика*': 'track and field',
  'гимнастик*': 'gymnastics',
  'музык*': 'music',
  'вокал*': 'singing',
  'танц*': 'dance',
  'фортепиано': 'piano',
  'гитар*': 'guitar',
  'домбр*|домбыра*': 'dombra',
  'рису*|рисован*|сурет сал*': 'drawing',
  'чтец*|мәнерлеп оқу*': 'recitation',
  'квн': 'KVN comedy',
  'эссе': 'essay writing',
  'бизнес*|кәсіпкерлік*': 'business',
  'стартап*': 'startup',
  'финанс*|қаржы*': 'finance',
}

const ROLES = {
  'волонтер*|доброволец|добровольц*|ерікті*': 'Volunteer',
  'капитан*': 'Captain',
  'президент*': 'President',
  'вице президент*': 'Vice president',
  'председател*|төраға*': 'Chair',
  'основател*|основал*|негізін қала*|құрылтайшы*': 'Founder',
  'создал*|создател*|разработал*|разработчи*|жасадым': 'Creator',
  'организатор*|организовал*|ұйымдастыр*': 'Organizer',
  'участни*|участвовал*|участие|сертификат* участни*|қатысушы*|қатыс*|член*|мүше*': 'Participant',
  'лидер*|руководител*|жетекші*|көшбасшы*': 'Leader',
  'староста*|старосто*|староста* класс*|старосто* класс*|сынып басшы*': 'Class president',
  'президент* школ*|мектеп президент*': 'School president',
  'стажер*|стажиров*|тағылымдама*': 'Intern',
  'окончил*|закончил*|выпускни*|бітірдім|бітірген': 'Graduate',
  'редактор*': 'Editor',
  'тренер*|жаттықтырушы*': 'Coach',
  'репетитор*': 'Tutor',
  'ментор*|наставни*|тәлімгер*': 'Mentor',
  'автор*': 'Author',
  'игрок*|ойыншы*': 'Player',
}

const OBJECTS = {
  'команд*|сборн*|құрама*': 'team',
  'клуб*|кружок*|кружк*|секци*|үйірме*': 'club',
  'совет*|кеңес*': 'council',
  'ученическ* совет*|оқушылар кеңес*': 'student council',
  'парламент*': 'parliament',
  'музыкальн* школ*|музыка мектеб*': 'music school',
  'художественн* школ*|сурет мектеб*': 'art school',
  'спортивн* школ*|спорт мектеб*': 'sports school',
  'приют* для животн*|жануарлар* баспана*': 'animal shelter',
  'детск* дом*|балалар үй*': "children's home",
  'дом* престарел*|қарттар үй*': 'nursing home',
  'больниц*|аурухана*|ауруханасы*': 'hospital',
  'библиотек*|кітапхана*': 'library',
  'газет*': 'newspaper',
  'журнал*': 'magazine',
  'хор|хора|хоре': 'choir',
  'оркестр*': 'orchestra',
  'театр*': 'theatre group',
  'компани*': 'company',
  'концерт*': 'concert',
  'благотворительн* концерт*|қайырымдылық концерт*': 'charity concert',
  'благотворительн* ярмарк*|қайырымдылық жәрмеңке*': 'charity fair',
  'субботник*|сенбілік*': 'community clean-up',
  'проект*|жоба*': 'project',
  'приложени*|қосымша*': 'app',
  'сайт*': 'website',
  'блог*': 'blog',
  'канал*': 'channel',
  'телеграм канал*|телеграмм канал*|telegram канал*': 'Telegram channel',
  'лагер*': 'camp',
  'красн* полумесяц*|қызыл жарты ай*': 'the Red Crescent',
}

const PLACES = {
  'алмат*': 'Almaty', 'астан*': 'Astana', 'шымкент*': 'Shymkent', 'караганд*|қарағанды*': 'Karaganda', 'актобе*|ақтөбе*': 'Aktobe',
  'тараз*': 'Taraz', 'павлодар*': 'Pavlodar', 'усть каменогорск*|өскемен*': 'Oskemen', 'семей|семее|семейде': 'Semey', 'атырау*': 'Atyrau',
  'костана*|қостанай*': 'Kostanay', 'кызылорд*|қызылорда*': 'Kyzylorda', 'уральск*|орал|оралда': 'Oral', 'петропавл*': 'Petropavl',
  'актау*|ақтау*': 'Aktau', 'туркестан*|түркістан*': 'Turkistan', 'кокшетау*|көкшетау*': 'Kokshetau', 'талдыкорган*|талдықорған*': 'Taldykorgan',
  'темиртау*|теміртау*': 'Temirtau', 'экибастуз*|екібастұз*': 'Ekibastuz', 'жезказган*|жезқазған*': 'Zhezkazgan',
  'ниш*|нзм*': 'Nazarbayev Intellectual School',
}

// Слова, которые ничего не меняют в смысле строки
const EMPTY =
  'я|мы|на|по|в|во|с|со|за|из|от|до|и|для|про|среди|у|о|об|к|при|мой|моя|мои|свой|свою|этап*|состав*|степен*|класс*|учащ*|ученик*|школьник*|' +
  'занял*|получил*|выиграл*|стал*|являюсь|был*|есть|имею|занима*|играю|увлека*|хожу|работа*|изучени*|город|городе|год*|г|' +
  'мен|менің|және|үшін|бойынша|арасында*|алдым|алды|болдым|болды|болып|иеленді*|жүлдел*|оқушы*|қалада|қаласы|қаласында|жыл*|бері|' +
  'ойнай*|айналыс*|үйрен*'

type Slot = 'whole' | 'award' | 'level' | 'event' | 'named' | 'subject' | 'role' | 'object' | 'place' | 'empty'
interface Entry {
  stems: string[]
  slot: Slot
  en: string
  level?: Level
}

const entries = (slot: Slot, words: Record<string, string>, level?: Level): Entry[] =>
  Object.entries(words).flatMap(([keys, en]) => keys.split('|').map((key) => ({ stems: key.split(' '), slot, en, level })))

// Длинные выражения раньше коротких: «настольный теннис» важнее, чем просто «теннис»
const DICTIONARY: Entry[] = [
  ...entries('whole', WHOLE, 'national'),
  ...entries('award', AWARDS),
  ...LEVELS.flatMap((level) => entries('level', LEVEL_WORDS[level], level)),
  ...entries('event', EVENTS),
  ...entries('named', NAMED, 'international'),
  ...entries('subject', SUBJECTS),
  ...entries('role', ROLES),
  ...entries('object', OBJECTS),
  ...entries('place', PLACES),
  ...entries('empty', { [EMPTY]: '' }),
].sort((a, b) => b.stems.join(' ').length - a.stems.join(' ').length)

const fits = (word: string | undefined, stem: string) =>
  word !== undefined && (stem.endsWith('*') ? word.startsWith(stem.slice(0, -1)) : word === stem)

const isCyrillic = /\p{Script=Cyrillic}/u
const ordinal = (n: number) => {
  const tail = n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${tail}`
}
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const title = (words: string) => words.replace(/(^| )([a-z])/g, (_, gap: string, letter: string) => gap + letter.toUpperCase())
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** Числа значат разное в зависимости от соседнего слова: место, степень, класс, срок, год. */
function readNumber(words: string[], at: number): { slot: 'award' | 'tail'; en: string; length: number } | null {
  const n = Number(words[at])
  const next = (stems: string, from = 1) => stems.split('|').some((stem) => fits(words[at + from], stem))
  if (/^\d{4}–\d{4}$/.test(words[at])) return { slot: 'tail', en: words[at], length: 1 }
  if (n >= 1990 && n < 2100) return { slot: 'tail', en: String(n), length: 1 }
  if (n < 1 || n > 1000) return null
  if (next('мест*|орын*')) return { slot: 'award', en: `${ordinal(n)} place`, length: 2 }
  if (next('степен*|дәреже*')) return { slot: 'award', en: `${ordinal(n)} degree diploma`, length: 2 }
  if (next('разряд*')) return { slot: 'award', en: `${ordinal(n)} sports rank`, length: 2 }
  if (next('класс*|сынып*') && n <= 12) return { slot: 'tail', en: `grade ${n}`, length: 2 }
  if (next('лет|год*|жыл*') && n <= 20) return { slot: 'tail', en: count(n, 'year'), length: 2 }
  if (next('месяц*|ай|айдан') && n <= 60) return { slot: 'tail', en: count(n, 'month'), length: 2 }
  if (next('час*|сағат*')) {
    const weekly = next('недел*|аптасына', 2) ? 3 : next('в', 2) && next('недел*', 3) ? 4 : 0
    return { slot: 'tail', en: count(n, 'hour') + (weekly ? ' per week' : ''), length: weekly || 2 }
  }
  return null
}

const WORD_NUMBERS: Record<string, string> = { 'перв': '1', 'втор': '2', 'трет': '3', 'бірінші': '1', 'екінші': '2', 'үшінші': '3' }

/** «1-ое», «первое», «I» → «1»; «2023 - 2025» → «2023–2025». */
function split(text: string): { words: string[]; original: string[] } {
  const clean = text.replace(/(\d)\s?[-–]\s?(?:\p{L}{1,3}|інші|ыншы)(?!\p{L})/gu, '$1')
  const original = clean.match(/\d{4}\s*[-–—]\s*\d{4}|\p{L}+|\d+/gu) ?? []
  const words = original.map((word, at) => {
    const lower = word.toLowerCase().replaceAll('ё', 'е')
    if (/^\d{4}\D+\d{4}$/.test(lower)) return lower.replace(/\D+/, '–')
    if (/^[iі]{1,3}$/.test(lower)) return String(lower.length)
    const spelled = Object.keys(WORD_NUMBERS).find((stem) => lower.startsWith(stem))
    return spelled && /^(мест|степен|орын|дәреже)/.test(original[at + 1]?.toLowerCase() ?? '') ? WORD_NUMBERS[spelled] : lower
  })
  return { words, original }
}

function read(text: string) {
  const { words, original } = split(text)
  const found: Record<Exclude<Slot, 'empty'> | 'tail' | 'name', Set<string>> = {
    whole: new Set(), award: new Set(), level: new Set(), event: new Set(), named: new Set(), subject: new Set(),
    role: new Set(), object: new Set(), place: new Set(), tail: new Set(), name: new Set(),
  }
  let level: Level | null = null
  let clear = words.length > 0 // все слова поняты
  for (let at = 0; at < words.length; ) {
    if (/^\d/.test(words[at])) {
      const number = readNumber(words, at)
      if (number) {
        const since = number.length === 1 && !number.en.includes('–') && (words[at - 1] === 'с' || fits(words[at + 1], 'жылдан'))
        found[number.slot].add(since ? `since ${number.en}` : number.en)
      } else clear = false
      at += number?.length ?? 1
      continue
    }
    const entry = DICTIONARY.find(({ stems }) => stems.every((stem, shift) => fits(words[at + shift], stem)))
    if (!entry) {
      if (isCyrillic.test(words[at])) clear = false
      else found.name.add(original[at])
    } else if (entry.slot !== 'empty') {
      found[entry.slot].add(entry.en)
      if (entry.level && (!level || LEVELS.indexOf(entry.level) > LEVELS.indexOf(level))) level = entry.level
    }
    at += entry?.stems.length ?? 1
  }
  return { found, level, clear }
}

type Found = ReturnType<typeof read>['found']

/** Собирает английскую строку. Если части не складываются в понятную фразу, возвращает пустую. */
function compose(found: Found): string {
  if (found.role.has('Volunteer')) found.role.delete('Participant') // «участвовал в волонтёрстве»: важнее второе слово
  const one = (slot: keyof Found) => [...found[slot]][0] ?? ''
  const tooMany = (['whole', 'level', 'event', 'named', 'subject', 'role', 'object', 'place'] as const).some((slot) => found[slot].size > 1)
  // «Диплом 2 степени» — это одна награда, а не две
  const awards = [...found.award].filter((award) => award !== 'Diploma' || ![...found.award].some((a) => a.endsWith('degree diploma')))
  if (tooMany || awards.length > 1) return ''

  const [award = ''] = awards
  const [whole, level, event, named, subject, role, object] = (['whole', 'level', 'event', 'named', 'subject', 'role', 'object'] as const).map(one)
  const name = [...found.name].join(' ')
  const join = (...parts: string[]) => parts.filter(Boolean).join(' ')
  const contest = named
    ? named + (subject && !named.includes('Olympiad in') && !named.includes(title(subject)) ? ` in ${title(subject)}` : '')
    : event && join(level, name, title(join(subject, event)))
  const isSchool = object.endsWith(' school') // музыкальная, спортивная: предмет пишется в скобках
  const group = object && (isSchool ? join(level.toLowerCase(), object) : join(level.toLowerCase(), name, subject, object))
  const inBrackets = isSchool && subject ? ` (${subject})` : ''

  const main = () => {
    if (whole) return award || contest || subject || role || object ? '' : whole
    if (award) {
      if (object || (role && role !== 'Participant')) return ''
      if (contest) return `${award}, ${contest}`
      if (award === 'Champion') return title(join(level, subject, award))
      return join(award, subject && `in ${subject}`) + (level && `, ${level.toLowerCase()} level`) + (name && `, ${name}`)
    }
    const article = level ? 'the ' : /^([aeiou]|IT\b)/.test(group) ? 'an ' : 'a '
    if (role === 'Volunteer' || role === 'Intern') {
      if (contest) return `${role} at the ${contest}`
      if (!object) return subject ? '' : join(role, name && `at ${name}`)
      return `${role} at ${object.startsWith('the ') ? object : article + group}`
    }
    if (role === 'Graduate') return isSchool ? `Graduate of ${article}${group}${inBrackets}` : ''
    if (role === 'Participant') {
      if (group) return `Member of the ${group}`
      if (contest || name) return `Participant, ${contest || join(name, subject)}`
      return subject ? `${capital(subject)} participant` : ''
    }
    if (role.endsWith(' president') && role !== 'Vice president') return contest || subject || object ? '' : role
    if (role) {
      if (group || contest) return `${role} of the ${group || contest}`
      return subject ? `${capital(subject)} ${role.toLowerCase()}` : ''
    }
    return contest || capital(group ? group + inBrackets : subject)
  }

  const start = main()
  return start && [start, one('place'), ...found.tail].filter(Boolean).join(', ')
}

/** С награды или роли начинается новое достижение: «2 место…», «капитан…». */
export function opening(text: string): boolean {
  const { words } = split(text)
  const at = words.findIndex((word) => !DICTIONARY.some(({ stems, slot }) => slot === 'empty' && stems.length === 1 && fits(word, stems[0])))
  if (/^\d/.test(words[at] ?? '')) return readNumber(words, at)?.slot === 'award'
  const entry = DICTIONARY.find(({ stems }) => stems.every((stem, shift) => fits(words[at + shift], stem)))
  return !!entry && ['award', 'whole', 'role'].includes(entry.slot)
}

/** Раньше достижения хранились просто строками: таким дописываем перевод и уровень. */
export function cleanAchievements(raw: unknown): Achievement[] {
  return (Array.isArray(raw) ? raw : []).flatMap((one): Achievement[] => {
    if (typeof one === 'string') return one.trim() ? [describe(one)] : []
    if (typeof one?.text !== 'string' || !one.text.trim()) return []
    return [
      {
        text: one.text,
        en: typeof one.en === 'string' ? one.en : '',
        kind: one.kind === 'honor' ? 'honor' : 'activity',
        level: LEVELS.includes(one.level) ? one.level : null,
      },
    ]
  })
}

const ENGLISH_HONOR = /\b(\d+(st|nd|rd|th) place|won|winner|awards?|medal(ist)?|prize|champion|finalist|laureate|honors?|scholarship|certificate)\b/i
const ENGLISH_LEVEL: Record<Level, RegExp> = {
  school: /\bschool\b/i,
  regional: /\b(regional|state|city|district|oblast)\b/i,
  national: /\b(national|republican|kazakhstan)\b/i,
  international: /\b(international|world|asian|global)\b/i,
}

export function describe(raw: string): Achievement {
  const text = raw.trim()
  if (text && !isCyrillic.test(text)) {
    const level = LEVELS.filter((one) => ENGLISH_LEVEL[one].test(text)).pop() ?? null
    return { text, en: text, kind: ENGLISH_HONOR.test(text) ? 'honor' : 'activity', level }
  }
  const { found, level, clear } = read(text)
  const kind = found.award.size || found.whole.size ? 'honor' : 'activity'
  return { text, en: clear ? compose(found) : '', kind, level }
}
