import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import type { Grant, UniversityCard as Card } from '../api/client'
import { useCases } from '../api/queries'
import About from '../components/About'
import { ApplyButton, Level } from '../components/controls'
import Cover from '../components/Cover'
import Flag, { Place } from '../components/Flag'
import { coverTexts } from '../components/GrantRow'
import { MonthBars, Ring, ScoreScale } from '../components/charts'
import RouteMap, { isPlaced } from '../components/RouteMap'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { Failed, Loading, RowSkeletons, useTitle } from '../components/states'
import { SOON } from '../components/UniversityCard'
import { local, useLang, useT, type Lang } from '../i18n'
import type { Dict } from '../i18n/ru'
import { byDeadline, casePath, caseTitle, check, checkText, deadlineOf, firstTasks, isKnown, planTasks, progress, suggest, useMe, type Case, type Task } from '../lib/agent'
import { applications, markDoc, type Target } from '../lib/applications'
import { grantTiming } from '../lib/deadlines'
import { essays } from '../lib/essay'
import { distanceKm, HOME, roughKm } from '../lib/geo'
import { interview, letterKey, letters } from '../lib/letter'
import { EMPTY_FORM, form } from '../lib/form'
import { dayMonth, daysLeft, integer, isoDate } from '../lib/format'
import { hasScores, profile } from '../lib/profile'

const SAT_SITE = 'https://satsuite.collegeboard.org/sat/registration'
const IELTS_SITE = 'https://ielts.org/take-a-test'

function taskTitle({ kind, doc, need }: Task, t: Dict): string {
  const { tasks } = t.agent
  if (kind === 'doc') return doc!.name ?? t.applications.docNames[doc!.id] ?? doc!.id
  if (kind === 'sat') return need ? tasks.sat(String(need)) : tasks.satAny
  return kind === 'ielts' ? tasks.ielts(String(need)) : tasks[kind]
}

function taskNames({ kind, apps }: Task, t: Dict, lang: Lang): string {
  if (kind === 'form' || kind === 'achievements') return '' // это дело для всех заявок сразу
  const names = apps.slice(0, 2).map((one) => one.uni?.short_name ?? caseTitle(one, lang)).join(', ')
  return apps.length > 2 ? `${names} ${t.agent.andMore(apps.length - 2)}` : names
}

const EXAMS = { sat: SAT_SITE, ielts: IELTS_SITE }
const EXAM_CHECKS = /^(sat|ielts|toefl)/

/** Одно главное дело: что сделать, зачем и одна кнопка. */
function Focus({ task, today, heading, onDone }: { task: Task; today: string; heading: RefObject<HTMLHeadingElement>; onDone: () => void }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const { kind, due, need, apps } = task
  const exam = kind === 'sat' || kind === 'ielts' ? kind : null
  // Какой балл не прошёл, говорит заявка с самым высоким требованием: на неё и ориентируются
  const strict = apps.find(({ uni }) => need !== undefined && [uni?.ielts_min, uni?.sat_min, uni?.sat_p25].includes(need)) ?? apps[0]
  const reason = exam && check({ ...strict, who }).find(({ id, weight }) => weight === 'stop' && EXAM_CHECKS.test(id) && id.startsWith('sat') === (exam === 'sat'))
  const names = taskNames(task, t, lang)
  const isEssay = task.doc?.id === 'essay'
  const open = t.agent.openCase(apps[0].uni?.short_name ?? caseTitle(apps[0], lang))
  return (
    <section className="focus">
      <p className={due === today ? 'due hot' : 'due'}>{due === today ? t.agent.now : due ? t.common.until(dayMonth(due, lang)) : t.agent.noDate}</p>
      <h2 ref={heading} tabIndex={-1}>
        {taskTitle(task, t)}
      </h2>
      {reason && <p>{checkText(reason, t, lang)}</p>}
      {names && <p>{t.agent.forApps(names)}</p>}
      <div className="actions">
        {exam && (
          <a className="btn" href={EXAMS[exam]} target="_blank" rel="noreferrer">
            {t.agent.book(exam.toUpperCase())}
            <Icon name="outside" size={17} />
          </a>
        )}
        {isEssay && (
          <Link to={`/letters?for=${letterKey(apps[0])}`} className="btn">
            {t.hub.letter}
          </Link>
        )}
        {kind === 'doc' && (
          <button type="button" className={isEssay ? 'btn quiet' : 'btn'} onClick={onDone}>
            {t.agent.markDone}
          </button>
        )}
        {kind === 'form' && (
          <Link to="/agent/form" className="btn">
            {t.agent.openForm}
          </Link>
        )}
        {kind === 'achievements' && (
          <Link to="/profile#achievements" className="btn">
            {t.agent.openAchievements}
          </Link>
        )}
        {(exam || (kind === 'doc' && !isEssay) || kind === 'send') && (
          <Link to={casePath(apps[0])} className={kind === 'send' ? 'btn' : 'btn quiet'}>
            {open}
          </Link>
        )}
      </div>
    </section>
  )
}

/** Ближайшая заявка как маршрут: карта, главное дело поверх неё и цифры пути. */
function Trip({ cases, unis, picked, children }: { cases: Case[]; unis: Card[]; picked: number | null; children: ReactNode }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const placed = cases.filter(({ uni }) => isPlaced(uni))
  const main = placed[0]
  if (!main) return <div className="hub plain">{children}</div>
  const uni = main.uni!
  if (!isPlaced(uni)) return null
  const { done, total } = progress(main, check({ ...main, who, unis }))
  const name = uni.short_name ?? local(uni, 'name', lang)
  const date = deadlineOf(main)
  const left = date === null ? null : daysLeft(date)
  const facts: [string, string, boolean?][] = [
    [t.hub.from, t.hub.home],
    [t.hub.to, local({ city_ru: uni.city_ru, city_kk: uni.city_kk, city_en: uni.city }, 'city', lang) || name],
    [t.hub.distance, t.hub.km(integer(roughKm(distanceKm(HOME, uni)), lang))],
    [t.hub.left, left === null ? t.common.dateUnknown : t.hub.days(left), left !== null && left <= SOON],
    [t.hub.ready, t.hub.of(done, total)],
  ]
  return (
    <section className="hub">
      <RouteMap
        unis={placed.map((one) => one.uni).filter(isPlaced)}
        main={uni}
        part={total ? done / total : 0}
        picked={picked}
        home={t.hub.home}
        label={t.hub.route(name, done, total)}
      />
      {children}
      <Link to={casePath(main)} className="trip" aria-label={t.agent.openCase(name)}>
        <dl>
          {facts.map(([title, value, hot]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd className={hot ? 'hot' : undefined}>{value}</dd>
            </div>
          ))}
        </dl>
      </Link>
    </section>
  )
}

const SCALES = { ielts: [5, 9], sat: [1000, 1600] } as const

/** Три рисунка: сколько готово, когда сроки и хватает ли балла. */
function Tiles({ cases, unis }: { cases: Case[]; unis: Card[] }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const all = cases.map((one) => progress(one, check({ ...one, who, unis })))
  const sum = (key: 'done' | 'total') => all.reduce((total, one) => total + one[key], 0)
  const dates = cases.map((one) => deadlineOf(one)).filter((date) => date !== null)
  const needs = (key: keyof typeof SCALES) =>
    cases.flatMap(({ uni }) => {
      const need = key === 'ielts' ? uni?.ielts_min : uni?.sat_required === 'not_used' ? null : (uni?.sat_min ?? uni?.sat_p25)
      return uni && need ? [{ name: uni.short_name ?? local(uni, 'name', lang), need }] : []
    })
  const exam = needs('ielts').length ? 'ielts' : 'sat'
  return (
    <div className="tiles">
      <section className="panel tile-ring">
        <div>
          <h2>{t.hub.all}</h2>
          <p className="note">{t.hub.allHint(cases.length)}</p>
          <p>
            <b>{t.hub.of(sum('done'), sum('total'))}</b>
          </p>
        </div>
        <Ring done={sum('done')} total={sum('total')} />
      </section>
      {dates.length > 0 && (
        <section className="panel">
          <h2>{t.hub.months}</h2>
          <MonthBars dates={dates} />
        </section>
      )}
      {needs(exam).length > 0 && (
        <section className="panel">
          <h2>{t.hub.score(exam.toUpperCase())}</h2>
          <ScoreScale needs={needs(exam)} mine={who.me[exam]} min={SCALES[exam][0]} max={SCALES[exam][1]} />
        </section>
      )}
    </div>
  )
}

/** Сверху одно дело на карте, под ним остальные по срокам заявок, справа сроки. */
function Plan({ cases, unis }: { cases: Case[]; unis: Card[] }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const [all, setAll] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // Отмеченное только что остаётся в списке зачёркнутым, пока открыта страница: галочку можно вернуть
  const [ticked, setTicked] = useState<string[]>([])
  const key = (app: Target, doc: string) => `${app.kind}:${app.ref}:${doc}`
  const keysOf = (task: Task) => task.apps.map(({ app }) => key(app, task.doc!.id))
  const isDone = (task: Task) => task.kind === 'doc' && keysOf(task).every((one) => ticked.includes(one))
  const tasks = planTasks(
    cases.map((one) => ({
      ...one,
      app: { ...one.app, docs: one.app.docs.map((doc) => ({ ...doc, done: doc.done && !ticked.includes(key(one.app, doc.id)) })) },
    })),
    who,
  )
  const main = tasks.find((task) => !isDone(task))
  const shown = all ? tasks : firstTasks(tasks)
  const stages = byDeadline(shown.filter((task) => task !== main))
  const today = isoDate(new Date())

  const toggle = (task: Task) => {
    const keys = keysOf(task)
    const done = isDone(task)
    flushSync(() => {
      markDoc(task.apps.map(({ app }) => app), task.doc!.id, !done)
      setTicked(done ? ticked.filter((one) => !keys.includes(one)) : [...ticked, ...keys])
    })
    // Дело переехало между карточкой и списком вместе с нажатой кнопкой: продолжаем с главного дела
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true })
  }
  // Нажатая кнопка исчезает: с клавиатуры продолжают с первого нового дела
  const showAll = () => {
    const before = new Set(shown.map((task) => task.key))
    flushSync(() => setAll(true))
    const fresh = [...list.current!.querySelectorAll<HTMLElement>('[data-task]')].find((row) => !before.has(row.dataset.task!))
    fresh?.querySelector<HTMLElement>('input, a')?.focus()
  }

  const row = (task: Task) => {
    const names = taskNames(task, t, lang)
    const text = (
      <span>
        {taskTitle(task, t)}
        {names && <small>{names}</small>}
      </span>
    )
    if (task.kind === 'doc')
      return (
        <label>
          <input type="checkbox" checked={isDone(task)} onChange={() => toggle(task)} />
          {text}
        </label>
      )
    if (task.kind === 'sat' || task.kind === 'ielts')
      return (
        <a href={EXAMS[task.kind]} target="_blank" rel="noreferrer">
          <Icon name="outside" />
          {text}
        </a>
      )
    return (
      <Link to={{ form: '/agent/form', achievements: '/profile#achievements', send: casePath(task.apps[0]) }[task.kind]}>
        <Icon name="go" />
        {text}
      </Link>
    )
  }

  return (
    <>
      <Trip cases={cases} unis={unis} picked={picked}>
        {/* key: у следующего дела своя кнопка, и второе нажатие подряд его случайно не отметит */}
        {main && <Focus key={main.key} task={main} today={today} heading={heading} onDone={() => toggle(main)} />}
      </Trip>
      <Tiles cases={cases} unis={unis} />
      <div className="agent">
      {stages.length > 0 && (
        <section className="panel next-tasks" ref={list}>
          <h2>{t.agent.next}</h2>
          {stages.map((stage) => (
            <div key={stage.date ?? ''}>
              <h3>
                {stage.date ? t.agent.by(dayMonth(stage.date, lang)) : t.agent.noDate}
                {stage.date && stage.expected && `, ${t.deadlines.expected}`}
              </h3>
              <ul className="ticks struck plan">
                {stage.tasks.map((task) => (
                  <li key={task.key} data-task={task.key}>
                    {row(task)}
                    {task.due && task.due !== today && <span className="due">{t.common.until(dayMonth(task.due, lang))}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {shown.length < tasks.length && (
            <button type="button" className="btn quiet mt-5" onClick={showAll}>
              {t.agent.showAll(tasks.length)}
            </button>
          )}
        </section>
      )}
      <Dates cases={cases} unis={unis} onPick={setPicked} />
      </div>
    </>
  )
}

/** Когда подавать: день и сколько осталось, либо почему даты нет. */
function Day({ one }: { one: Case }) {
  const t = useT()
  const lang = useLang()
  const timing = one.grant && grantTiming(one.grant)
  if (timing && !('date' in timing)) return <p className="day calm">{t.grants[timing.state]}</p>
  const date = deadlineOf(one)
  if (!date) return <p className="day calm">{t.common.dateUnknown}</p>
  const left = daysLeft(date)
  const expected = timing?.state === 'expected'
  return (
    <p className="day">
      <b>{dayMonth(date, lang)}</b>
      <small className={left <= SOON && !expected ? 'hot' : undefined}>
        {expected ? t.deadlines.expected : timing?.opens ? t.grants.opens(dayMonth(timing.opens, lang)) : t.common.daysLeft(left)}
      </small>
    </p>
  )
}

/** Навёл на строку или дошёл до неё с клавиатуры: карта наверху показывает этот маршрут. */
function Dates({ cases, unis, onPick }: { cases: Case[]; unis: Card[]; onPick: (uni: number | null) => void }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  return (
    <section className="panel">
      <h2>{t.agent.dates}</h2>
      <ul className="rows" onPointerLeave={() => onPick(null)} onBlur={() => onPick(null)}>
        {cases.map((one) => {
          const checks = check({ ...one, who, unis })
          const { done, total } = progress(one, checks)
          const low = checks.find(({ id }) => id === 'gpaLow') // единственное, что делом в плане не исправить
          return (
            <li key={`${one.app.kind}-${one.app.ref}`} onPointerEnter={() => onPick(one.uni?.id ?? null)} onFocus={() => onPick(one.uni?.id ?? null)}>
              <Day one={one} />
              <div>
                <h3>
                  <Link className="whole" to={casePath(one)}>
                    {caseTitle(one, lang)}
                  </Link>
                </h3>
                <p className="note">{t.agent.ready(done, total)}</p>
                {low && <p className="hot">{checkText(low, t, lang)}</p>}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Suggestions({ unis, grants }: { unis: Card[]; grants: Grant[] }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const [before] = useState(applications.get) // выбранное сейчас остаётся на месте, меняется только кнопка
  const known = hasScores(who.me)
  const found = suggest({ unis, grants, applications: before, who })
  const some = known ? found.unis.slice(0, 3) : []
  const more = found.grants.slice(0, 3)
  if (!some.length && !more.length) return null
  return (
    <section className="block">
      <h2>{t.agent.suggest}</h2>
      <p className="note">{known ? t.agent.suggestHint : t.agent.noScores}</p>
      <ul className="rows offers">
        {some.map((uni) => (
          <li key={uni.id}>
            <Cover of={uni} thumb />
            <div>
              <h3>
                <Link className="whole" to={`/u/${uni.slug}`}>
                  {local(uni, 'name', lang)}
                </Link>
              </h3>
              <Place of={uni} />
            </div>
            <div className="side-info">
              <Level level={uni.grant_level} />
              <Day one={{ uni } as Case} />
            </div>
            <div className="actions">
              <ApplyButton target={{ kind: 'uni', ref: uni.id }} small quiet />
            </div>
          </li>
        ))}
        {more.map((grant) => (
          <li key={grant.slug}>
            <span className="thumb-flag">{grant.country_code ? <Flag code={grant.country_code} /> : <Icon name="globe" />}</span>
            <div>
              <h3>
                <Link className="whole" to={`/grants/${grant.slug}`}>
                  {local(grant, 'title', lang)}
                </Link>
              </h3>
              <p className="note">{coverTexts(grant, t, lang).join(', ')}</p>
            </div>
            <div className="side-info">
              <Level level={grant.level} />
              <Day one={{ grant } as Case} />
            </div>
            <div className="actions">
              <ApplyButton target={{ kind: 'grant', ref: grant.slug }} small quiet />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Входа на сайт нет, поэтому стереть своё человек должен уметь сам: телефон бывает общим. */
function Privacy() {
  const t = useT()
  const [stage, setStage] = useState<'rest' | 'sure' | 'done'>('rest')
  const box = useRef<HTMLElement>(null)
  const go = (next: typeof stage) => {
    flushSync(() => setStage(next)) // кнопки меняются, поэтому фокус держит весь блок
    box.current?.focus()
  }
  const erase = () => {
    profile.set({ sat: null, ielts: null, budget: null, unt: null, gpa: null, achievements: [] })
    form.set(EMPTY_FORM)
    essays.set({})
    letters.set({})
    interview.set({})
    go('done')
  }
  return (
    <section className="block privacy" ref={box} tabIndex={-1}>
      <p className="note">{t.agent.privacy}</p>
      {stage === 'sure' ? (
        <>
          <p className="warning">{t.agent.eraseSure}</p>
          <div className="actions">
            <button type="button" className="btn" onClick={erase}>
              {t.agent.eraseYes}
            </button>
            <button type="button" className="btn quiet" onClick={() => go('rest')}>
              {t.agent.cancel}
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="btn quiet small" onClick={() => go('sure')}>
          {t.agent.erase}
        </button>
      )}
      <p className="note" role="status">
        {stage === 'done' && t.agent.erased}
      </p>
    </section>
  )
}

export default function Agent() {
  const t = useT()
  const { apps, cases, unis, grants, failed, retry } = useCases(true)
  useTitle(t.agent.title)
  const late = (one: Case) => deadlineOf(one) ?? '9999'
  const preparing = cases.filter(({ app }) => app.status === 'preparing').sort((a, b) => late(a).localeCompare(late(b)))

  // Пока рассказать нечего или готовить нечего, страница начинается с «О тебе». Место выбираем один раз:
  // если блок переедет во время работы, набранный текст пропадёт
  const who = useMe()
  const [aboutFirst] = useState(() => !isKnown(who) || !applications.get().some((app) => app.status === 'preparing'))

  return (
    <Page title={t.agent.title} lead={t.agent.lead}>
      {aboutFirst && <About />}
      {failed && <Failed onRetry={retry} />}
      {!failed && !(unis && grants) && (
        <Loading>
          <RowSkeletons count={3} />
        </Loading>
      )}
      {unis && grants && (
        <>
          {preparing.length > 0 ? (
            <Plan cases={preparing} unis={unis} />
          ) : (
            <section className="block">
              <h2>{t.agent.apps}</h2>
              <p className="lead">{apps.length ? t.agent.allSent : t.agent.noApps}</p>
            </section>
          )}
        </>
      )}
      {!aboutFirst && <About />}
      {unis && grants && <Suggestions unis={unis} grants={grants} />}
      <Privacy />
    </Page>
  )
}
