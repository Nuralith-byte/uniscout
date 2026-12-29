import { useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import type { Grant, UniversityCard as Card } from '../api/client'
import { useCases } from '../api/queries'
import About from '../components/About'
import { ApplyButton, Level } from '../components/controls'
import Cover from '../components/Cover'
import Flag, { Place } from '../components/Flag'
import { coverTexts } from '../components/GrantRow'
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
import { EMPTY_FORM, form } from '../lib/form'
import { dayMonth, daysLeft, isoDate } from '../lib/format'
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
        {kind === 'doc' && (
          <button type="button" className="btn" onClick={onDone}>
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
        {(exam || kind === 'doc' || kind === 'send') && (
          <Link to={casePath(apps[0])} className={kind === 'send' ? 'btn' : 'btn quiet'}>
            {open}
          </Link>
        )}
      </div>
    </section>
  )
}

/** Сверху одно дело, под ним остальные по срокам заявок. */
function Plan({ cases }: { cases: Case[] }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const [all, setAll] = useState(false)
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
  if (!tasks.length) return null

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
    <div>
      {/* key: у следующего дела своя кнопка, и второе нажатие подряд его случайно не отметит */}
      {main && <Focus key={main.key} task={main} today={today} heading={heading} onDone={() => toggle(main)} />}
      {stages.length > 0 && (
        <section className="next-tasks" ref={list}>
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
        </section>
      )}
      {shown.length < tasks.length && (
        <button type="button" className="btn quiet mt-5" onClick={showAll}>
          {t.agent.showAll(tasks.length)}
        </button>
      )}
    </div>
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

function Dates({ cases, unis }: { cases: Case[]; unis: Card[] }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  return (
    <section>
      <h2>{t.agent.dates}</h2>
      <ul className="rows">
        {cases.map((one) => {
          const checks = check({ ...one, who, unis })
          const { done, total } = progress(one, checks)
          const low = checks.find(({ id }) => id === 'gpaLow') // единственное, что делом в плане не исправить
          return (
            <li key={`${one.app.kind}-${one.app.ref}`}>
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
            <div className="agent">
              <Plan cases={preparing} />
              <Dates cases={preparing} unis={unis} />
            </div>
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
