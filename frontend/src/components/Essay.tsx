import { useId } from 'react'
import { Link } from 'react-router'
import type { UniversityCard } from '../api/client'
import { useT } from '../i18n'
import type { Case } from '../lib/agent'
import { essayNotes, essayParts, essays, length, type EssayNote, type EssayPart } from '../lib/essay'
import { letterKey } from '../lib/letter'
import { useStore } from '../lib/store'
import { SourceLinks } from './controls'
import Icon from './Icon'

/** Откуда взяты требования к эссе: у Common App темы на одной странице, а длина на другой. */
const RULES: Record<string, string[]> = {
  common_app: ['https://www.commonapp.org/apply/essay-prompts/', 'https://admissions.umich.edu/apply/first-year-applicants/essay-questions'],
  ucas: ['https://www.ucas.com/applying/applying-to-university/writing-your-personal-statement/how-to-write-your-personal-statement'],
}

/** Поля черновика: человек пишет сам, сайт считает длину и показывает, что проверить. */
export function Drafts({ one, unis }: { one: Pick<Case, 'uni' | 'grant'>; unis: UniversityCard[] }) {
  const t = useT()
  const id = useId()
  const texts = useStore(essays)
  const parts = essayParts(one)
  const notes = essayNotes(parts, texts, unis, one.uni)
  const system = one.uni?.application_system ?? 'direct'
  const isShared = system in RULES
  const total = parts.reduce((sum, part) => sum + length(texts[part.key] ?? '', part.unit), 0)

  const say = ({ id: note, values: [value] }: EssayNote, unit: EssayPart['unit']) => {
    if (note === 'short' || note === 'long' || note === 'total') return t.agent.notes[note](t.agent[unit](Number(value)))
    return t.agent.notes[note === 'names' && isShared ? 'namesShared' : note](String(value))
  }

  return (
    <div className="essay">
      {parts.map(({ key, unit, min, max }, place) => {
        const text = texts[key] ?? ''
        const mine = notes.filter((note) => note.key === key)
        return (
          <div key={key}>
            <label htmlFor={id + place}>{parts.length > 1 ? t.agent.ucas[place] : one.grant ? t.agent.draft : t.agent.essayDraft}</label>
            <textarea
              id={id + place}
              className="input"
              lang={one.grant ? undefined : 'en'}
              rows={6}
              maxLength={20_000}
              value={text}
              aria-describedby={`${id}${place}-notes`}
              onChange={(event) => essays.set({ ...texts, [key]: event.target.value })}
            />
            <div id={`${id}${place}-notes`} className="note">
              <p>
                {t.agent[unit](length(text, unit))}
                {min !== null && `, ${t.agent.needed(min, parts.length > 1 ? null : max)}`}
              </p>
              {mine.map((note) => (
                <p key={note.id} className="hot">
                  {say(note, unit)}
                </p>
              ))}
            </div>
          </div>
        )
      })}
      {parts.length > 1 && <p className="note">{t.agent.ucasTotal(total)}</p>}
      {isShared && (
        <p className="sources">
          {RULES[system].length > 1 ? t.common.sources : t.common.source}: <SourceLinks urls={RULES[system]} />
        </p>
      )}
    </div>
  )
}

export default function Essay({ one, unis }: { one: Case; unis: UniversityCard[] }) {
  const t = useT()
  const rules: Record<string, string> = t.agent.essayRules
  return (
    <section className="block" id="essay">
      <h2>{t.agent.essay}</h2>
      <p className="note">
        {rules[one.uni?.application_system ?? 'direct'] ?? rules.direct} {t.agent.essayOwn}
      </p>
      <Link to={`/letters?for=${letterKey(one)}`} className="btn quiet mb-4">
        <Icon name="letter" size={18} />
        {t.hub.letter}
      </Link>
      <Drafts one={one} unis={unis} />
    </section>
  )
}
