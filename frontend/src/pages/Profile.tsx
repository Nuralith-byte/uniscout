import { useId, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { useAllUnis } from '../api/queries'
import CopyButton from '../components/CopyButton'
import Cover from '../components/Cover'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { useTitle } from '../components/states'
import { local, useLang, useT } from '../i18n'
import { describe, LEVELS, type Achievement } from '../lib/achievement'
import { useMe } from '../lib/agent'
import { answerGroups, asText } from '../lib/answers'
import { gaps } from '../lib/fit'
import { money } from '../lib/format'
import { hasScores, profile, RANGES } from '../lib/profile'
import { useStore } from '../lib/store'

type Score = keyof typeof RANGES

function Slider({ name }: { name: Score }) {
  const t = useT()
  const lang = useLang()
  const me = useStore(profile)
  const id = useId()
  const { min, max, step } = RANGES[name]
  const value = me[name]
  const shown = value ?? (name === 'budget' ? max : min) // бюджет не указан — значит любой
  const text = value === null ? (name === 'budget' ? t.profile.anyBudget : t.profile.noResult) : name === 'budget' ? money(value, 'USD', lang) : String(value)
  return (
    <div className={value === null ? 'score none' : 'score'}>
      <div>
        <label htmlFor={id}>{t.profile[name]}</label>
        <output htmlFor={id}>{text}</output>
        {value !== null && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t.profile.reset(t.profile[name])}
            title={t.profile.reset(t.profile[name])}
            onClick={() => profile.set({ ...me, [name]: null })}
          >
            <Icon name="close" size={16} />
          </button>
        )}
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        aria-valuetext={text}
        style={{ '--p': `${((shown - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(event) => profile.set({ ...me, [name]: Number(event.target.value) })}
      />
    </div>
  )
}

interface ChoiceProps {
  label: string
  value: string
  options: [value: string, name: string][]
  onChange: (value: string) => void
}
const Choice = ({ label, value, options, onChange }: ChoiceProps) => (
  <label>
    {label}
    <span className="field">
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
      <Icon name="down" size={18} />
    </span>
  </label>
)

/** Строка с переводом. Раскрывается, если надо поправить английский текст, вид или уровень. */
function AchievementRow({ one, isNew, onChange }: { one: Achievement; isNew: boolean; onChange: (next: Achievement) => void }) {
  const t = useT()
  const [open] = useState(isNew && !one.en) // только что добавлено, а перевода нет: сразу предлагаем его написать
  return (
    <details open={open}>
      <summary>
        <span>
          {one.text}
          {!one.en.trim() && <small className="hot">{t.profile.noEnglish}</small>}
          {one.en.trim() && one.en !== one.text && <small lang="en">{one.en}</small>}
        </span>
        <Icon name="down" size={18} />
      </summary>
      <div className="edit">
        <label className="wide">
          {t.profile.english}
          <textarea
            className="input"
            lang="en"
            rows={2}
            value={one.en}
            maxLength={300}
            onChange={(event) => onChange({ ...one, en: event.target.value.replace(/\n/g, ' ') })} // в анкете это одна строка
          />
        </label>
        <Choice
          label={t.profile.kind}
          value={one.kind}
          options={[
            ['honor', t.profile.kinds.honor],
            ['activity', t.profile.kinds.activity],
          ]}
          onChange={(kind) => onChange({ ...one, kind: kind as Achievement['kind'] })}
        />
        <Choice
          label={t.profile.level}
          value={one.level ?? ''}
          options={[['', t.profile.noLevel], ...LEVELS.map((level): [string, string] => [level, t.profile.levels[level]])]}
          onChange={(level) => onChange({ ...one, level: LEVELS.find((name) => name === level) ?? null })}
        />
      </div>
    </details>
  )
}

function Achievements() {
  const t = useT()
  const who = useMe()
  const { me } = who
  const [text, setText] = useState('')
  const [added, setAdded] = useState('')
  const all = asText(answerGroups(who, null))
  const save = (achievements: Achievement[]) => profile.set({ ...me, achievements })
  const add = () => {
    if (!text.trim()) return
    save([...me.achievements, describe(text)])
    setAdded(text.trim())
    setText('')
  }
  return (
    <section className="panel achievements" id="achievements">
      <h2>{t.profile.achievements}</h2>
      <p className="note">{t.profile.achievementsHint}</p>
      <form
        className="inline-form mt-4 mb-3"
        onSubmit={(event) => {
          event.preventDefault()
          add()
        }}
      >
        <input
          className="input"
          value={text}
          maxLength={300}
          placeholder={t.profile.achievementPlaceholder}
          aria-label={t.profile.achievements}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="btn">
          {t.profile.add}
        </button>
      </form>
      <ul>
        {me.achievements.map((one, place) => (
          <li key={`${place} ${one.text}`}>
            <AchievementRow
              one={one}
              isNew={one.text === added}
              onChange={(next) => save(me.achievements.map((other) => (other === one ? next : other)))}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label={t.profile.remove(one.text)}
              title={t.profile.remove(one.text)}
              onClick={() => save(me.achievements.filter((other) => other !== one))}
            >
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
      </ul>
      {(hasScores(me) || me.achievements.length > 0) && (
        <div className="mt-4">
          <CopyButton text={all} label={t.profile.copy} />
        </div>
      )}
    </section>
  )
}

export default function Profile() {
  const t = useT()
  const lang = useLang()
  const me = useStore(profile)
  const { data: unis } = useAllUnis()
  const fitting = unis?.filter((uni) => gaps(uni, me).length === 0)
  useTitle(t.profile.title)

  return (
    <Page title={t.profile.title} lead={t.profile.lead}>
      <div className="scores">
        <div className="grid gap-5">
          <section className="panel">
            <Slider name="sat" />
            <Slider name="ielts" />
            <Slider name="budget" />
            <Slider name="unt" />
            <Slider name="gpa" />
          </section>
          <Achievements />
        </div>
        <section className="panel soft">
          <h2>{t.profile.fitCount}</h2>
          {hasScores(me) ? (
            <>
              <b className="big">{fitting?.length ?? '–'}</b>
              <p className="note">{unis && t.profile.of(unis.length)}</p>
              <Link to="/?show=fit" className="btn mt-4">
                {t.profile.show}
              </Link>
              <ul className="fitting">
                {fitting?.map((uni) => (
                  <li key={uni.id}>
                    <Cover of={uni} small />
                    <Link className="whole" to={`/u/${uni.slug}`}>
                      {uni.short_name ?? local(uni, 'name', lang)}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="note">{t.profile.fitEmpty}</p>
          )}
        </section>
      </div>
    </Page>
  )
}
