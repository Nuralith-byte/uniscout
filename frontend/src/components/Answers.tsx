import { Link } from 'react-router'
import { useT } from '../i18n'
import { useMe } from '../lib/agent'
import { answerGroups, asText } from '../lib/answers'
import CopyButton from './CopyButton'

/** Ответы на английском, которые человек сам вставляет в анкету вуза. */
export default function Answers({ system }: { system: string | null }) {
  const t = useT()
  const groups = answerGroups(useMe(), system)
  return (
    <section className="block answers">
      <h2>{t.agent.answers}</h2>
      <p className="note">{t.agent.answersHint}</p>
      {groups.map(({ id, answers, more, untranslated }) => {
        const isList = id === 'honors' || id === 'activities'
        return (
          <div key={id}>
            <h3>{t.agent.groups[id]}</h3>
            <ul>
              {answers.map(({ id: field, label, text, max, level }, place) => {
                const about = [level && t.profile.levels[level], max && `${text.length} / ${max}`].filter(Boolean).join(', ')
                return (
                  <li key={field + place}>
                    <div>
                      {!isList && (
                        <p className="note">
                          {t.agent.fields[field]} {label !== t.agent.fields[field] && <span lang="en">({label})</span>}
                        </p>
                      )}
                      <p lang="en">{text}</p>
                      {about && <p className={max && text.length > max ? 'note hot' : 'note'}>{about}</p>}
                    </div>
                    <CopyButton text={text} label={t.agent.copy(isList ? text : t.agent.fields[field])} icon />
                  </li>
                )
              })}
            </ul>
            {more > 0 && <p className="note">{t.agent.tooMany(more)}</p>}
            {untranslated > 0 && (
              <p className="note">
                {t.agent.untranslated(untranslated)}{' '}
                <Link className="link" to="/profile#achievements">
                  {t.agent.go.achievements}
                </Link>
              </p>
            )}
          </div>
        )
      })}
      <div className="mt-6">
        <CopyButton text={asText(groups)} label={t.agent.copyAll} />
      </div>
    </section>
  )
}
