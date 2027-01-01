import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { Link, NavLink, useParams, useSearchParams } from 'react-router'
import type { UniversityCard } from '../api/client'
import { useCases } from '../api/queries'
import { SourceLinks } from '../components/controls'
import CopyButton from '../components/CopyButton'
import { Drafts } from '../components/Essay'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { Failed, Loading, NotFound, RowSkeletons, useTitle } from '../components/states'
import { useLang, useT, type Lang } from '../i18n'
import type { Dict } from '../i18n/ru'
import { askBy, casePath, caseTitle, deadlineOf, inEnglish, isKnown, useMe, type Case } from '../lib/agent'
import { essayParts, essays, length } from '../lib/essay'
import { shortDate } from '../lib/format'
import {
  ANSWER_TIME, answerKey, assemble, EXAMPLES, INTERVIEW, interview, kindOf, letterKey, letterNotes, letters, PLANS, readyShare,
  type InterviewId, type LetterKind, type LetterNote, type Question,
} from '../lib/letter'
import { useStore } from '../lib/store'

const TABS = ['letter', 'teacher', 'interview'] as const
type Tab = (typeof TABS)[number]

/** Откуда советы. Полный список и что именно взято — docs/14-letters.md. */
const SOURCES: Record<LetterKind | 'teacher' | 'interview', string[]> = {
  letter: ['https://uni-goettingen.de/en/648936.html', 'https://osa.uni-freiburg.de/scholarships/wp-content/uploads/sites/47/2024/08/Tips_LetterOfMotivation.pdf'],
  ucas: ['https://www.ucas.com/applying/applying-to-university/writing-your-personal-statement/how-to-write-your-personal-statement'],
  common_app: ['https://www.commonapp.org/apply/essay-prompts/'],
  teacher: ['https://bigfuture.collegeboard.org/plan-for-college/apply-to-college/application-process/how-to-get-a-great-letter-of-recommendation'],
  interview: ['https://www.timeshighereducation.com/student/advice/10-common-college-interview-questions-and-how-answer-them', 'https://www.topuniversities.com/student-info/admissions-advice/how-answer-common-admission-interview-questions'],
}
const Sources = ({ of }: { of: keyof typeof SOURCES }) => {
  const t = useT()
  return (
    <p className="sources">
      {SOURCES[of].length > 1 ? t.common.sources : t.common.source}: <SourceLinks urls={SOURCES[of]} />
    </p>
  )
}

/** Одно письмо: у Common App и UCAS оно общее на несколько вузов. */
interface Letter {
  key: string
  kind: LetterKind
  english: boolean
  cases: Case[]
}
const shortName = (one: Case, lang: Lang) => one.uni?.short_name ?? caseTitle(one, lang)

function lettersOf(cases: Case[]): Letter[] {
  const all = new Map<string, Letter>()
  for (const one of cases) {
    const key = letterKey(one)
    const known = all.get(key)
    if (known) known.cases.push(one)
    else all.set(key, { key, kind: kindOf(one), english: inEnglish(one), cases: [one] })
  }
  return [...all.values()]
}

function Ask({ letter, at, go }: { letter: Letter; at: number; go: (to: number) => void }) {
  const t = useT()
  const id = useId()
  const who = useMe()
  const answers = useStore(letters)
  const heading = useRef<HTMLHeadingElement>(null)
  const [back, setBack] = useState(false)
  const list = PLANS[letter.kind].flat()
  const question = list[at]
  const key = (one: Question) => answerKey(one, letter.key, letter.english)
  const text = answers[key(question)] ?? ''
  const [title, hint] = t.letters.questions[question]
  const [weak, strong] = EXAMPLES[question]
  const write = (next: string) => letters.set({ ...answers, [key(question)]: next })
  const move = (to: number) => {
    flushSync(() => {
      setBack(to < at)
      go(to)
    })
    heading.current?.focus({ preventScroll: true })
  }
  const facts = question === 'proof' ? who.me.achievements.map((one) => (letter.english ? one.en.trim() : one.text)).filter((fact) => fact && !text.includes(fact)) : []

  return (
    <section className="panel ask">
      <ol className="steps-line" aria-label={t.letters.tabs.letter}>
        {list.map((one, place) => (
          <li key={one} data-done={!!answers[key(one)]?.trim() || undefined}>
            <button type="button" aria-current={place === at ? 'step' : undefined} aria-label={`${t.letters.question(place + 1, list.length)}: ${t.letters.questions[one][0]}`} onClick={() => move(place)}>
              {answers[key(one)]?.trim() && place !== at ? <Icon name="check" size={16} /> : place + 1}
            </button>
          </li>
        ))}
      </ol>
      <div className={back ? 'ask-body back-in' : 'ask-body'} key={question}>
        <h2 ref={heading} tabIndex={-1} id={`${id}-title`}>
          {title}
        </h2>
        <p id={`${id}-hint`}>{hint}</p>
        <dl className="pair">
          <div>
            <dt>{t.letters.weak}</dt>
            <dd lang="en">{weak}</dd>
          </div>
          <div className="good">
            <dt>{t.letters.strong}</dt>
            <dd lang="en">{strong}</dd>
          </div>
        </dl>
        <p className="note">{t.letters.sample}</p>
        <textarea
          className="input"
          rows={4}
          maxLength={6000}
          lang={letter.english ? 'en' : undefined}
          value={text}
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-hint ${id}-scope`}
          onChange={(event) => write(event.target.value)}
        />
        <p className="note scope" id={`${id}-scope`}>
          <span>
            {question === 'here' ? t.letters.single : t.letters.shared}. {letter.english ? t.letters.language : t.letters.languageLocal}
          </span>
          <span>{t.agent.words(length(text, 'words'))}</span>
        </p>
        {facts.length > 0 && (
          <div className="inserts">
            <p className="note">{t.letters.insert}</p>
            {facts.map((fact) => (
              <button key={fact} type="button" className="chip" onClick={() => write(`${text.trim()}${text.trim() ? ' ' : ''}${fact}${/[.!?]$/.test(fact) ? '' : '.'}`)}>
                <Icon name="plus" size={16} />
                {fact}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="actions">
        {at < list.length - 1 && (
          <button type="button" className="btn" onClick={() => move(at + 1)}>
            {t.letters.next}
          </button>
        )}
        {at === list.length - 1 && (
          <a href="#draft" className="btn">
            {t.letters.toDraft}
          </a>
        )}
        {at > 0 && (
          <button type="button" className="btn quiet" onClick={() => move(at - 1)}>
            {t.letters.back}
          </button>
        )}
      </div>
    </section>
  )
}

function Sheet({ letter, unis }: { letter: Letter; unis: UniversityCard[] }) {
  const t = useT()
  const lang = useLang()
  const answers = useStore(letters)
  const drafts = useStore(essays)
  const [before, setBefore] = useState<Record<string, string> | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const { kind, key, english, cases } = letter
  const one: Pick<Case, 'uni' | 'grant'> = cases[0] ?? {}
  const parts = essayParts(one)
  const read = (question: Question) => answers[answerKey(question, key, english)] ?? ''
  const { done, total } = readyShare(kind, read)
  const texts = parts.map((part) => drafts[part.key] ?? '')
  const written = texts.some((text) => text.trim())
  const fresh = assemble(kind, read)
  const same = fresh.every((text, place) => text === texts[place])

  const build = () => {
    setBefore(written ? Object.fromEntries(parts.map((part, place) => [part.key, texts[place]])) : null)
    essays.set({ ...drafts, ...Object.fromEntries(parts.map((part, place) => [part.key, fresh[place]])) })
    setSaid(t.letters.built)
  }
  const undo = () => {
    essays.set({ ...drafts, ...before })
    setBefore(null)
    setSaid(t.letters.restored)
  }
  const say = ({ id, value }: LetterNote) => {
    const text: string | ((value: string) => string) = t.letters.notes[id]
    return typeof text === 'string' ? text : text(value!)
  }
  const target = kind !== 'letter' ? undefined : one.uni ? [one.uni.name_en, one.uni.short_name] : undefined
  const notes = texts.flatMap((text) => letterNotes(text, { english, names: target?.filter((name): name is string => !!name) }))

  return (
    <section className="sheet-paper" id="draft">
      <header>
        <h2>{t.letters.draft}</h2>
        <span className="due">{t.hub.of(done, total)}</span>
      </header>
      {written ? (
        <Drafts one={one} unis={unis} />
      ) : (
        <div className="preview">
          {done === 0 && <p className="note">{t.letters.draftEmpty}</p>}
          {PLANS[kind].flat().map((question) =>
            read(question).trim() ? (
              <p key={question} lang={english ? 'en' : undefined}>
                {read(question).trim()}
              </p>
            ) : (
              <p key={question} className="gap">
                {t.letters.questions[question][0]}
              </p>
            ),
          )}
        </div>
      )}
      <div className="actions">
        {!same && done > 0 && (
          <button type="button" className={written ? 'btn quiet' : 'btn'} onClick={build}>
            {written ? t.letters.rebuild : t.letters.build}
          </button>
        )}
        {before && (
          <button type="button" className="btn quiet" onClick={undo}>
            {t.letters.undo}
          </button>
        )}
        {written && <CopyButton text={texts.filter(Boolean).join('\n\n')} label={t.agent.copyText} />}
        {written && cases.length === 1 && (
          <Link to={`${casePath(cases[0])}#essay`} className="btn quiet">
            {t.letters.openCase}: {shortName(cases[0], lang)}
          </Link>
        )}
      </div>
      <p className="note" role="status">
        {said}
      </p>
      <div className="review">
        <h3>{t.letters.check}</h3>
        {!written && <p className="note">{t.letters.checkEmpty}</p>}
        {written && notes.length === 0 && (
          <p className="fit yes">
            <Icon name="check" size={18} />
            {t.letters.clean}
          </p>
        )}
        <ul>
          {notes.map((note, place) => (
            <li key={place}>
              <Icon name="alert" size={18} />
              {say(note)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Writer({ cases, unis }: { cases: Case[]; unis: UniversityCard[] }) {
  const t = useT()
  const lang = useLang()
  const [address, setAddress] = useSearchParams()
  const [at, setAt] = useState(0)
  const all = lettersOf(cases)
  const letter = all.find(({ key }) => key === address.get('for')) ?? all[0] ?? { key: 'draft', kind: 'letter' as const, english: true, cases: [] }
  const name = ({ cases: some }: Letter) => {
    const names = some.slice(0, 2).map((one) => shortName(one, lang)).join(', ')
    return some.length > 2 ? `${names} ${t.agent.andMore(some.length - 2)}` : names
  }
  const last = PLANS[letter.kind].flat().length - 1

  return (
    <>
      {all.length > 0 ? (
        <div className="chips" role="group" aria-label={t.letters.target}>
          {all.map((one) => (
            <button
              key={one.key}
              type="button"
              className="chip"
              aria-pressed={one.key === letter.key}
              onClick={() => {
                setAt(0)
                setAddress({ for: one.key }, { replace: true, preventScrollReset: true })
              }}
            >
              {name(one)}
            </button>
          ))}
        </div>
      ) : (
        <p className="note mb-5">
          {t.letters.noTarget}. {t.letters.noTargetHint}
        </p>
      )}
      <p className="rule">{t.letters.rules[letter.kind]}</p>
      <div className="writer">
        <Ask letter={letter} at={Math.min(at, last)} go={setAt} />
        <Sheet key={letter.key} letter={letter} unis={unis} />
      </div>
      <Sources of={letter.kind} />
    </>
  )
}

/** Памятка учителю: только то, что человек сам рассказал сайту. */
function factSheet(who: ReturnType<typeof useMe>, cases: Case[], t: Dict, lang: Lang): string {
  const { me, form } = who
  const scores = (['sat', 'ielts', 'unt', 'gpa'] as const).filter((key) => me[key] !== null).map((key) => `${t.profile[key]} ${me[key]}`)
  const line = (name: string, value: string) => value && `${name}: ${value}`
  const words = t.letters.teacher
  return [
    line(words.name, `${form.firstName} ${form.lastName}`.trim()),
    line(words.major, form.major.trim()),
    line(words.where, cases.map((one) => caseTitle(one, lang)).join(', ')),
    line(words.scores, scores.join(', ')),
    me.achievements.length ? `${words.achievements}:\n${me.achievements.map((one) => `- ${one.text}`).join('\n')}` : '',
    `${words.remember}:\n- `,
  ]
    .filter(Boolean)
    .join('\n')
}

function Teacher({ cases }: { cases: Case[] }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const words = t.letters.teacher
  const sheet = factSheet(who, cases, t, lang)
  const wanted = cases.filter(({ app }) => app.docs.some(({ id }) => id === 'references'))
  return (
    <div className="writer">
      <div>
        <section className="panel">
          <h2>{words.whoTitle}</h2>
          <ul className="points">
            {words.who.map((one) => (
              <li key={one}>{one}</li>
            ))}
          </ul>
        </section>
        <section className="panel mt-4">
          <h2>{words.askTitle}</h2>
          {wanted.length === 0 && <p className="note">{t.letters.noTargetHint}</p>}
          {wanted.length > 0 && <p className="note">{words.askHint}</p>}
          {wanted.map((one, place) => {
            const date = askBy(deadlineOf(one))
            const text = t.agent.teacherText(caseTitle(one, lang), date ? shortDate(date, lang) : '')
            return (
              <details className="fold" key={`${one.app.kind}:${one.app.ref}`} open={place === 0}>
                <summary>
                  {caseTitle(one, lang)}
                  <Icon name="down" size={18} />
                </summary>
                <p className="ready">{text}</p>
                <CopyButton text={text} label={t.agent.copyText} />
              </details>
            )
          })}
        </section>
      </div>
      <section className="sheet-paper">
        <header>
          <h2>{words.sheetTitle}</h2>
        </header>
        <p className="note">{isKnown(who) ? words.sheetHint : words.sheetEmpty}</p>
        {isKnown(who) && <p className="facts-sheet">{sheet}</p>}
        <div className="actions">
          {isKnown(who) && <CopyButton text={sheet} label={t.agent.copyText} />}
          <Link to="/profile" className="btn quiet">
            {words.fill}
          </Link>
        </div>
        <Sources of="teacher" />
      </section>
    </div>
  )
}

const QUESTIONS = Object.keys(INTERVIEW) as InterviewId[]

/** Тренировка: вопрос крупно, полторы минуты на ответ вслух. */
function Practice() {
  const t = useT()
  const lang = useLang()
  const words = t.letters.interview
  const [at, setAt] = useState(0)
  const [ends, setEnds] = useState<number | null>(null)
  const [left, setLeft] = useState(ANSWER_TIME)
  const running = ends !== null
  const question = QUESTIONS[at]

  useEffect(() => {
    if (ends === null) return
    // Считаем от часов: свёрнутая вкладка замедляет таймеры
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((ends - Date.now()) / 1000))
      setLeft(next)
      if (next === 0) setEnds(null)
    }, 250)
    return () => clearInterval(timer)
  }, [ends])

  const start = () => {
    setLeft(ANSWER_TIME)
    setEnds(running ? null : Date.now() + ANSWER_TIME * 1000)
  }
  const other = () => {
    setEnds(null)
    setLeft(ANSWER_TIME)
    setAt((now) => (now + 1 + Math.floor(Math.random() * (QUESTIONS.length - 1))) % QUESTIONS.length)
  }
  return (
    <section className="practice">
      <div className="clock" role="timer" aria-label={words.time(left)} style={{ '--left': left / ANSWER_TIME } as CSSProperties}>
        <b>{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</b>
      </div>
      <div>
        <h2 lang="en">{INTERVIEW[question]}</h2>
        {lang !== 'en' && <p className="said">{words.about[question][0]}</p>}
        <p>{words.about[question][1]}</p>
        <div className="actions">
          <button type="button" className="btn" onClick={start}>
            {running ? words.stop : words.start}
          </button>
          <button type="button" className="btn quiet" onClick={other}>
            {words.other}
          </button>
        </div>
        <p role="status" className="over">
          {left === 0 && words.over}
        </p>
      </div>
    </section>
  )
}

function Interview() {
  const t = useT()
  const lang = useLang()
  const id = useId()
  const saved = useStore(interview)
  const words = t.letters.interview
  return (
    <>
      <Practice />
      <section className="block">
        <h2>{words.list}</h2>
        <p className="note">{words.hint}</p>
        <ol className="questions">
          {QUESTIONS.map((question) => (
            <li key={question} className="panel">
              <h3 lang="en">{INTERVIEW[question]}</h3>
              {lang !== 'en' && <p>{words.about[question][0]}</p>}
              <p className="note">{words.about[question][1]}</p>
              <label htmlFor={id + question}>{words.words}</label>
              <textarea
                id={id + question}
                className="input"
                rows={2}
                maxLength={2000}
                value={saved[question] ?? ''}
                onChange={(event) => interview.set({ ...saved, [question]: event.target.value })}
              />
            </li>
          ))}
        </ol>
      </section>
      <Sources of="interview" />
    </>
  )
}

export default function Letters() {
  const t = useT()
  const params = useParams()
  const { apps, cases, unis, grants, failed, retry } = useCases()
  useTitle(t.letters.title)
  const tabs = useRef<HTMLElement>(null)
  // На телефоне вкладки листаются: открытая не должна прятаться за краем
  useEffect(() => {
    const open = tabs.current?.querySelector<HTMLElement>('[aria-current]')
    if (open) tabs.current!.scrollLeft = open.offsetLeft - 16
  }, [params.tab, t])
  const tab = (params.tab ?? 'letter') as Tab
  if (!TABS.includes(tab)) return <NotFound />

  const late = (one: Case) => deadlineOf(one) ?? '9999'
  const preparing = cases.filter(({ app }) => app.status === 'preparing').sort((a, b) => late(a).localeCompare(late(b)))
  const waiting = tab !== 'interview' && apps.length > 0 && !failed && !(unis && grants)
  return (
    <Page title={t.letters.title} lead={t.letters.lead}>
      <nav ref={tabs} className="segmented tabs" aria-label={t.letters.title}>
        {TABS.map((name) => (
          <NavLink key={name} to={name === 'letter' ? '/letters' : `/letters/${name}`} end>
            {t.letters.tabs[name]}
          </NavLink>
        ))}
      </nav>
      {failed && tab !== 'interview' && <Failed onRetry={retry} />}
      {waiting && (
        <Loading>
          <RowSkeletons count={2} />
        </Loading>
      )}
      {!waiting && !failed && tab === 'letter' && <Writer cases={preparing} unis={unis ?? []} />}
      {!waiting && !failed && tab === 'teacher' && <Teacher cases={preparing} />}
      {tab === 'interview' && <Interview />}
    </Page>
  )
}
