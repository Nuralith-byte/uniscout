import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import { useCases } from '../api/queries'
import Cover from '../components/Cover'
import Documents from '../components/Documents'
import Flag, { Place } from '../components/Flag'
import { Timing } from '../components/GrantRow'
import Icon from '../components/Icon'
import Meter from '../components/Meter'
import Page from '../components/Page'
import { Failed, Loading, RowSkeletons, useTitle } from '../components/states'
import { SOON } from '../components/UniversityCard'
import { useLang, useT } from '../i18n'
import { casePath, caseTitle, type Case } from '../lib/agent'
import { removeApplication, updateApplication, type Status } from '../lib/applications'
import { dayMonth, daysLeft } from '../lib/format'

function Card(one: Case) {
  const { app, uni, grant } = one
  const t = useT()
  const lang = useLang()
  const title = caseTitle(one, lang)
  const ready = app.docs.filter((doc) => doc.done).length
  const left = uni?.next_deadline ? daysLeft(uni.next_deadline) : null
  const button = (status: Status, text: ReactNode, quiet?: boolean) => (
    <button type="button" className={`btn small${quiet ? ' quiet' : ''}`} onClick={() => updateApplication(app, { status })}>
      {text}
    </button>
  )
  return (
    <li className={uni ? 'app' : 'app for-grant'}>
      {uni && <Cover of={uni} small />}
      <button
        type="button"
        className="icon-btn"
        aria-label={t.applications.remove(title)}
        title={t.applications.remove(title)}
        onClick={() => removeApplication(app)}
      >
        <Icon name="close" size={18} />
      </button>
      <h3>
        <Link to={uni ? `/u/${uni.slug}` : `/grants/${grant!.slug}`}>{title}</Link>
      </h3>
      {uni && <Place of={uni} />}
      {grant && (
        <p className="place">
          {grant.country_code && <Flag code={grant.country_code} />}
          {t.applications.grant}
        </p>
      )}

      {app.status === 'preparing' && (
        <>
          {left !== null && (
            <span className={left <= SOON ? 'due hot' : 'due'}>
              {t.common.daysLeft(left)}, {t.common.until(dayMonth(uni!.next_deadline!, lang))}
            </span>
          )}
          {grant && (
            <div className="mt-3">
              <Timing grant={grant} />
            </div>
          )}
          <details className="docs">
            <summary>
              <Meter done={ready} total={app.docs.length} />
              <p>
                {t.applications.docs(ready, app.docs.length)}
                <Icon name="down" size={18} />
              </p>
            </summary>
            <Documents app={app} />
          </details>
          <div className="actions">
            <Link to={casePath(one)} className="btn small">
              {t.agent.prepare}
            </Link>
            {button('sent', t.applications.markSent, true)}
          </div>
        </>
      )}
      {app.status === 'sent' && (
        <>
          {app.sentOn && <span className="due">{t.applications.sentOn(dayMonth(app.sentOn, lang))}</span>}
          <div className="actions">
            {button('accepted', t.applications.accepted)}
            {button('rejected', t.applications.rejected, true)}
            {button('preparing', t.applications.undo, true)}
          </div>
        </>
      )}
      {(app.status === 'accepted' || app.status === 'rejected') && (
        <>
          <p className={app.status === 'accepted' ? 'stamp' : 'stamp no'}>
            {app.status === 'accepted' ? t.applications.acceptedStamp : t.applications.rejectedStamp}
          </p>
          <div className="actions">{button('sent', t.applications.undo, true)}</div>
        </>
      )}
    </li>
  )
}

const COLUMNS: { name: 'preparing' | 'sent' | 'answered'; statuses: Status[]; dot: string }[] = [
  { name: 'preparing', statuses: ['preparing'], dot: 'var(--button)' },
  { name: 'sent', statuses: ['sent'], dot: 'var(--edge)' },
  { name: 'answered', statuses: ['accepted', 'rejected'], dot: 'var(--accent)' },
]

export default function Applications() {
  const t = useT()
  const { apps, cases, unis, grants, failed, retry } = useCases()
  const ready = unis && grants
  useTitle(t.applications.title)

  return (
    <Page
      title={t.applications.title}
      lead={
        apps.length > 0 && (
          <>
            {t.applications.lead}{' '}
            <Link className="link" to="/agent">
              {t.agent.openPlan}
            </Link>
          </>
        )
      }
    >
      {apps.length === 0 ? (
        <div className="empty">
          <p>{t.applications.empty}</p>
          <Link to="/" className="btn">
            {t.common.toCatalog}
          </Link>
        </div>
      ) : (
        <>
          {failed && <Failed onRetry={retry} />}
          {!ready && !failed && (
            <Loading>
              <RowSkeletons count={3} />
            </Loading>
          )}
          {ready && (
            <div className="board">
              {COLUMNS.map(({ name, statuses, dot }) => {
                const mine = cases.filter(({ app }) => statuses.includes(app.status))
                return (
                  <section key={name}>
                    <h2 style={{ '--dot': dot } as CSSProperties}>
                      {t.applications.columns[name]} <span>{mine.length}</span>
                    </h2>
                    {mine.length === 0 && <p className="note">{t.applications.columnEmpty}</p>}
                    <ul>
                      {mine.map((card) => (
                        <Card key={`${card.app.kind}-${card.app.ref}`} {...card} />
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}
    </Page>
  )
}
