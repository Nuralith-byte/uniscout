import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { useLang, useT } from '../i18n'
import { useMe } from '../lib/agent'
import { form, formProblems } from '../lib/form'
import { money, shortDate } from '../lib/format'
import { profile } from '../lib/profile'
import { takeIn, understand, type Understood } from '../lib/understand'
import Icon from './Icon'

const SCORES = ['sat', 'ielts', 'unt', 'gpa', 'budget'] as const

/** «О тебе»: человек пишет свободно, агент раскладывает по местам, человек проверяет и сохраняет. */
export default function About() {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const { me } = who
  const [stage, setStage] = useState<'rest' | 'write' | 'check'>('rest')
  const [text, setText] = useState('')
  const [found, setFound] = useState<Understood | null>(null)
  const [off, setOff] = useState<string[]>([]) // с чего человек снял галочку
  const [said, setSaid] = useState<string | null>(null)
  const id = useId()
  const start = useRef<HTMLElement | null>(null)
  const startHere = (node: HTMLElement | null) => {
    start.current = node
  }

  const score = (key: (typeof SCORES)[number], value: number) => `${t.profile[key]} ${key === 'budget' ? money(value, 'USD', lang) : value}`
  const facts = [
    ...SCORES.filter((key) => me[key] !== null).map((key) => score(key, me[key]!)),
    ...who.form.exams.split(',').map((exam) => exam.trim()),
    me.achievements.length ? t.agent.achievements(me.achievements.length) : '',
  ].filter(Boolean)
  const shown = stage === 'rest' && facts.length === 0 ? 'write' : stage

  /** Клавиатура и программа чтения с экрана продолжают с нового шага, а не с начала страницы. */
  const go = (next: typeof stage, message: string | null = null) => {
    flushSync(() => {
      setStage(next)
      setSaid(message)
    })
    start.current?.focus()
  }
  const read = () => {
    const next = understand(text)
    const isEmpty = !Object.keys(next.scores).length && !next.exams.length && !next.achievements.length
    if (isEmpty) return setSaid(t.agent.nothing)
    setFound(next)
    setOff([])
    go('check')
  }
  const save = () => {
    const isOn = (name: string) => !off.includes(name)
    const next = takeIn(
      {
        scores: Object.fromEntries(Object.entries(found!.scores).filter(([key]) => isOn(key))),
        exams: found!.exams.filter(isOn),
        ieltsDate: isOn('ielts') ? found!.ieltsDate : null,
        achievements: found!.achievements.filter((one) => isOn(one.text)),
        skipped: [],
      },
      me,
      who.form,
    )
    profile.set(next.me)
    form.set(next.form)
    setText('')
    go('rest', t.agent.saved)
  }

  const rows = found && [
    ...SCORES.flatMap((key) => {
      const value = found.scores[key]
      const date = key === 'ielts' && found.ieltsDate ? `, ${shortDate(found.ieltsDate, lang)}` : ''
      return value == null ? [] : [{ key: key as string, title: score(key, value) + date, more: null }]
    }),
    ...found.exams.map((exam) => ({ key: exam, title: exam, more: null })),
    ...found.achievements.map((one) => ({ key: one.text, title: one.text, more: one.en || t.agent.noEnglish })),
  ]
  const left = formProblems(who.form, me).length

  return (
    <section className="panel about">
      <h2 tabIndex={-1} ref={shown === 'rest' ? startHere : undefined}>
        {t.agent.about}
      </h2>

      {shown === 'write' && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            read()
          }}
        >
          <label htmlFor={id}>{t.agent.story}</label>
          <p className="note" id={`${id}-hint`}>
            {t.agent.storyHint}
          </p>
          <textarea
            id={id}
            ref={startHere}
            className="input"
            rows={5}
            maxLength={5000}
            value={text}
            placeholder={`${t.agent.example}\n${t.agent.storyExample}`}
            aria-describedby={`${id}-hint`}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="actions">
            <button type="submit" className="btn">
              {t.agent.read}
            </button>
            {facts.length > 0 && (
              <button type="button" className="btn quiet" onClick={() => go('rest')}>
                {t.agent.cancel}
              </button>
            )}
          </div>
        </form>
      )}

      {shown === 'check' && rows && (
        <>
          <h3 tabIndex={-1} ref={startHere}>
            {t.agent.found}
          </h3>
          <p className="note">{t.agent.foundHint}</p>
          <ul className="ticks">
            {rows.map(({ key, title, more }) => (
              <li key={key}>
                <label>
                  <input
                    type="checkbox"
                    checked={!off.includes(key)}
                    onChange={() => setOff(off.includes(key) ? off.filter((one) => one !== key) : [...off, key])}
                  />
                  <span>
                    {title}
                    {more && more !== title && <small>{more}</small>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {found!.skipped.length > 0 && (
            <>
              <h3>{t.agent.skipped}</h3>
              <p className="note">{t.agent.skippedHint}</p>
              <ul className="points">
                {found!.skipped.map((one) => (
                  <li key={one}>{one}</li>
                ))}
              </ul>
            </>
          )}
          <div className="actions">
            <button type="button" className="btn" onClick={save}>
              {t.agent.save}
            </button>
            <button type="button" className="btn quiet" onClick={() => go('write')}>
              {t.agent.edit}
            </button>
          </div>
        </>
      )}

      {shown === 'rest' && (
        <>
          <ul className="facts">
            {facts.map((fact, place) => (
              <li key={place} className="pill">
                {fact}
              </li>
            ))}
          </ul>
          <div className="actions">
            <button type="button" className="btn quiet" onClick={() => go('write')}>
              <Icon name="plus" size={18} />
              {t.agent.addMore}
            </button>
            <Link to="/agent/form" className="btn quiet">
              {left ? t.agent.formLeft(left) : t.agent.form}
            </Link>
            <Link to="/profile" className="btn quiet">
              {t.agent.scores}
            </Link>
          </div>
        </>
      )}
      <p className="note" role="status">
        {said}
      </p>
    </section>
  )
}
