import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import type { Grant, UniversityCard as Card } from '../api/client'
import { useCases } from '../api/queries'
import About from '../components/About'
import { ApplyButton } from '../components/controls'
import Cover from '../components/Cover'
import Flag from '../components/Flag'
import GrantRow from '../components/GrantRow'
import Icon from '../components/Icon'
import Meter from '../components/Meter'
import Page from '../components/Page'
import { Failed, Loading, RowSkeletons, useTitle } from '../components/states'
import UniversityCard from '../components/UniversityCard'
import { useLang, useT, type Lang } from '../i18n'
import type { Dict } from '../i18n/ru'
import { casePath, caseTitle, check, checkText, deadlineOf, firstTasks, planTasks, progress, suggest, useMe, type Case, type Task } from '../lib/agent'
import { applications, markDoc, type Target } from '../lib/applications'
import { EMPTY_FORM, form } from '../lib/form'
import { dayMonth, isoDate } from '../lib/format'
import { essays } from '../lib/essay'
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

function Plan({ cases }: { cases: Case[] }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const [all, setAll] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  // Отмеченное только что остаётся на месте зачёркнутым, пока открыта страница: список не прыгает, и галочку можно вернуть
  const [ticked, setTicked] = useState<string[]>([])
  const key = (app: Target, doc: string) => `${app.kind}:${app.ref}:${doc}`
  const tasks = planTasks(
    cases.map((one) => ({
      ...one,
      app: { ...one.app, docs: one.app.docs.map((doc) => ({ ...doc, done: doc.done && !ticked.includes(key(one.app, doc.id)) })) },
    })),
    who,
  )
  const shown = all ? tasks : firstTasks(tasks)
  const today = isoDate(new Date())
  // Нажатая кнопка исчезает: с клавиатуры продолжают с первого нового дела
  const showAll = () => {
    flushSync(() => setAll(true))
    list.current?.children[shown.length]?.querySelector<HTMLElement>('input, a')?.focus()
  }

  const row = (task: Task) => {
    const title = taskTitle(task, t)
    const names = taskNames(task, t, lang)
    const text = (
      <span>
        {title}
        {names && <small>{names}</small>}
      </span>
    )
    if (task.kind === 'doc') {
      const keys = task.apps.map(({ app }) => key(app, task.doc!.id))
      const done = keys.every((one) => ticked.includes(one))
      const toggle = () => {
        markDoc(task.apps.map(({ app }) => app), task.doc!.id, !done)
        setTicked(done ? ticked.filter((one) => !keys.includes(one)) : [...ticked, ...keys])
      }
      return (
        <label>
          <input type="checkbox" checked={done} onChange={toggle} />
          {text}
        </label>
      )
    }
    if (task.kind === 'sat' || task.kind === 'ielts')
      return (
        <a href={task.kind === 'sat' ? SAT_SITE : IELTS_SITE} target="_blank" rel="noreferrer">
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
    <section>
      <h2>{t.agent.plan}</h2>
      <ul className="ticks struck plan" ref={list}>
        {shown.map((task) => (
          <li key={task.key}>
            {row(task)}
            <span className={task.due === today ? 'pill hot' : 'due'}>
              {task.due === today ? t.agent.now : task.due ? t.common.until(dayMonth(task.due, lang)) : t.agent.noDate}
            </span>
          </li>
        ))}
      </ul>
      {shown.length < tasks.length && (
        <button type="button" className="btn quiet mt-4" onClick={showAll}>
          {t.agent.showAll(tasks.length)}
        </button>
      )}
    </section>
  )
}

function CaseRow({ one, unis }: { one: Case; unis: Card[] }) {
  const t = useT()
  const lang = useLang()
  const checks = check({ ...one, who: useMe(), unis })
  const { done, total } = progress(one, checks)
  const main = checks[0]
  return (
    <li>
      {one.uni ? (
        <Cover of={one.uni} thumb />
      ) : (
        <span className="thumb-flag">{one.grant!.country_code ? <Flag code={one.grant!.country_code} /> : <Icon name="globe" />}</span>
      )}
      <div>
        <h3>
          <Link className="whole" to={casePath(one)}>
            {caseTitle(one, lang)}
          </Link>
        </h3>
        <Meter done={done} total={total} />
        <p className="note">{t.agent.ready(done, total)}</p>
        {main.weight !== 'ok' && <p className={main.weight === 'stop' ? 'bad' : undefined}>{checkText(main, t, lang)}</p>}
      </div>
    </li>
  )
}

function Suggestions({ unis, grants }: { unis: Card[]; grants: Grant[] }) {
  const t = useT()
  const who = useMe()
  const [before] = useState(applications.get) // выбранное сейчас остаётся на месте, меняется только кнопка
  const known = hasScores(who.me)
  const found = suggest({ unis, grants, applications: before, who })
  const cards = known ? found.unis.slice(0, 3) : []
  const rows = found.grants.slice(0, 3)
  if (!cards.length && !rows.length) return null
  return (
    <section className="block">
      <h2>{t.agent.suggest}</h2>
      <p className="note">{known ? t.agent.suggestHint : t.agent.noScores}</p>
      {cards.length > 0 && (
        <div className="cards mb-8">
          {cards.map((uni) => (
            <UniversityCard key={uni.id} uni={uni} sub>
              <ApplyButton target={{ kind: 'uni', ref: uni.id }} small />
            </UniversityCard>
          ))}
        </div>
      )}
      <ul className="grants">
        {rows.map((grant) => (
          <GrantRow key={grant.slug} grant={grant} sub />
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

  return (
    <Page title={t.agent.title} lead={t.agent.lead}>
      <About />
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
              <section>
                <h2>{t.agent.apps}</h2>
                <ul className="cases">
                  {preparing.map((one) => (
                    <CaseRow key={`${one.app.kind}-${one.app.ref}`} one={one} unis={unis} />
                  ))}
                </ul>
              </section>
            </div>
          ) : (
            <section className="block">
              <h2>{t.agent.apps}</h2>
              <p className="lead">{apps.length ? t.agent.allSent : t.agent.noApps}</p>
            </section>
          )}
          <Suggestions unis={unis} grants={grants} />
        </>
      )}
      <Privacy />
    </Page>
  )
}
