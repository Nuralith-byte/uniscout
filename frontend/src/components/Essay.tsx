import { useId } from 'react'
import type { UniversityCard } from '../api/client'
import { useT } from '../i18n'
import type { Case } from '../lib/agent'
import { essayNotes, essayParts, essays, length, type EssayNote, type EssayPart } from '../lib/essay'
import { useStore } from '../lib/store'
import { SourceLinks } from './controls'

/** Откуда взяты требования к эссе: у Common App темы на одной странице, а длина на другой. */
const RULES: Record<string, string[]> = {
  common_app: ['https://www.commonapp.org/apply/essay-prompts/', 'https://admissions.umich.edu/apply/first-year-applicants/essay-questions'],
  ucas: ['https://www.ucas.com/applying/applying-to-university/writing-your-personal-statement/how-to-write-your-personal-statement'],
}

/** Черновики: человек пишет сам, агент считает длину и показывает, что проверить. */
export default function Essay({ one, unis }: { one: Case; unis: UniversityCard[] }) {
  const t = useT()
  const id = useId()
  const texts = useStore(essays)
  const parts = essayParts(one)
  const notes = essayNotes(parts, texts, unis, one.uni)
  const system = one.uni?.application_system ?? 'direct'
  const isShared = system in RULES
  const rule = t.agent.essayRules[system as keyof typeof t.agent.essayRules] ?? t.agent.essayRules.direct
  const total = parts.reduce((sum, part) => sum + length(texts[part.key] ?? '', part.unit), 0)

  const say = ({ id: note, values: [value] }: EssayNote, unit: EssayPart['unit']) => {
    if (note === 'short' || note === 'long' || note === 'total') return t.agent.notes[note](t.agent[unit](Number(value)))
    return t.agent.notes[note === 'names' && isShared ? 'namesShared' : note](String(value))
  }

  return (
    <section className="block essay" id="essay">
      <h2>{t.agent.essay}</h2>
      <p className="note">
        {rule} {t.agent.essayOwn}
      </p>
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
    </section>
  )
}
