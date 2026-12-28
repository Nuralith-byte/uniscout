import { useQuery } from '@tanstack/react-query'
import { useRef, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Link, useParams } from 'react-router'
import { api, type GrantDetail, type UniversityCard } from '../api/client'
import { grantQuery, uniQuery, useAllUnis } from '../api/queries'
import Answers from '../components/Answers'
import { ApplyButton } from '../components/controls'
import CopyButton from '../components/CopyButton'
import Documents from '../components/Documents'
import Essay from '../components/Essay'
import Flag, { Place } from '../components/Flag'
import { Timing } from '../components/GrantRow'
import Icon, { type IconName } from '../components/Icon'
import Meter from '../components/Meter'
import Page from '../components/Page'
import { Broken, Loading, NotFound, Problem, RowSkeletons, useTitle } from '../components/states'
import { SOON } from '../components/UniversityCard'
import { localLines, useLang, useT } from '../i18n'
import type { Dict } from '../i18n/ru'
import { askBy, caseTitle, check, checkText, deadlineOf, inEnglish, progress, useMe, WEIGHTS, type Case, type Check, type CheckId, type Weight } from '../lib/agent'
import { applications, isSame, updateApplication, type Target } from '../lib/applications'
import { countryName } from '../lib/countries'
import { daysLeft, money, shortDate } from '../lib/format'
import { safeUrl } from '../lib/links'
import { useStore } from '../lib/store'

const MARKS: Record<Weight, IconName> = { stop: 'close', todo: 'todo', risk: 'alert', ok: 'check' }

/** Куда идти, чтобы исправить найденное. */
type Place = keyof Dict['agent']['go']
const PLACES: Partial<Record<CheckId, Place>> = {
  form: 'form', toeflScale: 'form',
  gpaMissing: 'profile', satMissing: 'profile', satMissingRange: 'profile', satMissingAny: 'profile', ieltsMissing: 'profile',
  achievements: 'achievements', noAchievements: 'achievements',
  moneyGrant: 'grants', moneyDiscount: 'grants',
  docs: 'docs', essay: 'essay',
}

function Checks({ checks, uni, heading }: { checks: Check[]; uni?: UniversityCard; heading: RefObject<HTMLHeadingElement> }) {
  const t = useT()
  const lang = useLang()
  const links: Record<Place, string> = {
    form: '/agent/form',
    profile: '/profile',
    achievements: '/profile#achievements',
    grants: `/u/${uni?.slug}#grants`,
    docs: '#docs',
    essay: '#essay',
  }
  const list = (weight: Weight) => (
    <ul>
      {checks
        .filter((one) => one.weight === weight)
        .map((one) => {
          const place = PLACES[one.id]
          return (
            <li key={one.id} data-weight={weight}>
              <Icon name={MARKS[weight]} />
              <p>
                {checkText(one, t, lang)}{' '}
                {place && (
                  <Link className="link" to={links[place]}>
                    {t.agent.go[place]}
                  </Link>
                )}
              </p>
            </li>
          )
        })}
    </ul>
  )
  const count = (weight: Weight) => checks.filter((one) => one.weight === weight).length
  const isFine = checks.every((one) => one.weight === 'ok')
  return (
    <section className="block checks">
      <h2 ref={heading} tabIndex={-1}>
        {t.agent.check}
      </h2>
      {WEIGHTS.filter((weight) => weight !== 'ok' && count(weight)).map((weight) => (
        <div key={weight}>
          <h3>{t.agent.weights[weight]}</h3>
          {list(weight)}
        </div>
      ))}
      {count('ok') > 0 && (
        <details className="fold" open={isFine}>
          <summary>
            {t.agent.weights.ok}: {count('ok')}
            <Icon name="down" size={18} />
          </summary>
          {list('ok')}
        </details>
      )}
    </section>
  )
}

/** Условия и шаги гранта галочками. Запоминаются по русской строке: она не меняется, когда меняют язык сайта. */
function GrantTicks({ one, field, title, hint }: { one: Case & { grant: GrantDetail }; field: 'who' | 'how'; title: string; hint: string }) {
  const lang = useLang()
  const { app, grant } = one
  const names = localLines(grant, field, 'ru')
  const lines = localLines(grant, field, lang)
  if (!lines.length) return null
  return (
    <section className="block">
      <h2>{title}</h2>
      <p className="note">{hint}</p>
      <ul className={field === 'how' ? 'ticks struck' : 'ticks'}>
        {lines.map((line, place) => {
          const name = names[place] ?? line
          const on = app.ticks.includes(name)
          return (
            <li key={line}>
              <label>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => updateApplication(app, { ticks: on ? app.ticks.filter((tick) => tick !== name) : [...app.ticks, name] })}
                />
                <span>{line}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Letter({ one }: { one: Case }) {
  const t = useT()
  const lang = useLang()
  const date = askBy(deadlineOf(one))
  const text = t.agent.teacherText(caseTitle(one, lang), date ? shortDate(date, lang) : '')
  return (
    <details className="fold">
      <summary>
        {t.agent.teacher}
        <Icon name="down" size={18} />
      </summary>
      <p className="ready">{text}</p>
      <CopyButton text={text} label={t.agent.copyText} />
    </details>
  )
}

function When({ uni, grant }: Pick<Case, 'uni' | 'grant'>) {
  const t = useT()
  const lang = useLang()
  if (grant) return <Timing grant={grant} />
  const left = uni?.next_deadline ? daysLeft(uni.next_deadline) : null
  if (left === null) return <p className="timing calm">{t.common.dateUnknown}</p>
  return (
    <p className={left <= SOON ? 'timing hot' : 'timing'}>
      {t.common.daysLeft(left)}
      <small>{t.common.until(shortDate(uni!.next_deadline!, lang))}</small>
    </p>
  )
}

/** Правый столбец: сколько готово, где подать и отметка «отправлено». Кнопку «Отправить» на сайте вуза нажимает только человек. */
function Send({ one, checks, site }: { one: Case; checks: Check[]; site: string | null }) {
  const t = useT()
  const lang = useLang()
  const { app, uni } = one
  const { done, total } = progress(one, checks)
  const fee = uni?.application_fee_usd
  const heading = useRef<HTMLHeadingElement>(null)
  const status = (next: 'sent' | 'preparing') => {
    flushSync(() => updateApplication(app, { status: next })) // нажатая кнопка исчезает вместе со своим блоком
    heading.current?.focus()
  }

  if (app.status !== 'preparing') {
    const date = app.sentOn ? shortDate(app.sentOn, lang) : ''
    return (
      <aside className="panel soft">
        <h2 ref={heading} tabIndex={-1}>
          {t.agent.send}
        </h2>
        <p>{app.status === 'sent' ? t.agent.sent(date) : t.applications.sentOn(date)}</p>
        <Link to="/applications" className="btn">
          {t.nav.applications}
        </Link>
        <button type="button" className="btn quiet" onClick={() => status('preparing')}>
          {t.applications.undo}
        </button>
      </aside>
    )
  }
  return (
    <aside className="panel soft">
      <h2 ref={heading} tabIndex={-1}>
        {t.agent.send}
      </h2>
      <When {...one} />
      <Meter done={done} total={total} />
      <p className="note">
        {t.agent.ready(done, total)}
        {fee ? `. ${t.agent.fee(money(fee, 'USD', lang))}` : ''}
      </p>
      <ol className="steps">
        {t.agent.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {checks.some((found) => found.weight === 'stop') && <p className="warning">{t.agent.stopFirst}</p>}
      {site ? (
        <a className="btn" href={site} target="_blank" rel="noreferrer" onClick={() => api.outboundClick(site, uni?.id)}>
          {t.agent.openSite}
          <Icon name="outside" size={17} />
        </a>
      ) : (
        <p className="note">{t.agent.noSite}</p>
      )}
      <button type="button" className="btn quiet" onClick={() => status('sent')}>
        {t.applications.markSent}
      </button>
    </aside>
  )
}

function Preparing({ uni, grant, site, unis }: { uni?: UniversityCard; grant?: GrantDetail; site: string | null; unis: UniversityCard[] }) {
  const t = useT()
  const lang = useLang()
  const who = useMe()
  const target: Target = uni ? { kind: 'uni', ref: uni.id } : { kind: 'grant', ref: grant!.slug }
  const app = useStore(applications).find((one) => isSame(one, target))
  const title = caseTitle({ uni, grant }, lang)
  const checksHeading = useRef<HTMLHeadingElement>(null)
  useTitle(title)

  const one: Case | undefined = app && { app, uni, grant }
  const checks = one ? check({ ...one, who, unis }) : []
  const has = (doc: string) => app?.docs.some(({ id }) => id === doc)

  return (
    <Page
      back={{ to: '/agent', name: t.agent.title }}
      place={
        <>
          {uni && <Place of={uni} />}
          {grant && (
            <p className="place">
              {grant.country_code && <Flag code={grant.country_code} />}
              {grant.country_code ? countryName(grant.country_code, lang) : t.grants.differentCountries}
            </p>
          )}
        </>
      }
      title={title}
      under={
        <>
          <p className="mt-3">
            <Link className="link alone" to={uni ? `/u/${uni.slug}` : `/grants/${grant!.slug}`}>
              {uni ? t.agent.page.uni : t.agent.page.grant}
            </Link>
          </p>
          {/* На телефоне «Отправка» в самом конце страницы, а срок нужен сразу */}
          {app?.status === 'preparing' && (
            <div className="when">
              <When uni={uni} grant={grant} />
            </div>
          )}
        </>
      }
    >
      <div className="split prepare">
        <div>
          {!one && (
            <div className="empty">
              <p className="mb-4">{t.agent.notAdded}</p>
              <ApplyButton target={target} onAdded={() => checksHeading.current?.focus()} />
            </div>
          )}
          {one && one.app.status === 'preparing' && <Checks checks={checks} uni={uni} heading={checksHeading} />}
          {one && grant && (
            <>
              <GrantTicks one={{ ...one, grant }} field="who" title={t.grant.who} hint={t.agent.whoHint} />
              <GrantTicks one={{ ...one, grant }} field="how" title={t.grant.how} hint={t.agent.howHint} />
            </>
          )}
          {one && (
            <section className="block" id="docs">
              <h2>{t.agent.docs}</h2>
              <Documents app={one.app} />
              {has('references') && <Letter one={one} />}
            </section>
          )}
          {one && has('essay') && <Essay one={one} unis={unis} />}
          {one && inEnglish(one) && <Answers system={uni?.application_system ?? null} />}
        </div>
        {one && <Send one={one} checks={checks} site={site} />}
      </div>
    </Page>
  )
}

/** Одна страница на вуз (/agent/u/kaist) и на грант (/agent/grants/gks-bachelor). */
export default function Prepare() {
  const { kind, slug = '' } = useParams()
  const t = useT()
  const unis = useAllUnis()
  const uni = useQuery({ ...uniQuery(slug), enabled: kind === 'u' })
  const grant = useQuery({ ...grantQuery(slug), enabled: kind === 'grants' })

  if (kind !== 'u' && kind !== 'grants') return <NotFound />
  const one = kind === 'u' ? uni : grant
  if (one.error && !one.data) return <Problem error={one.error} onRetry={one.refetch} />
  if (unis.error && !unis.data) return <Broken onRetry={unis.refetch} />
  if (!one.data || !unis.data)
    return (
      <Page back={{ to: '/agent', name: t.agent.title }}>
        <Loading>
          <RowSkeletons count={4} />
        </Loading>
      </Page>
    )
  const card = unis.data.find((other) => other.id === uni.data?.id)
  if (kind === 'u' && !card) return <NotFound />
  return (
    <Preparing
      key={slug}
      uni={card}
      grant={grant.data}
      site={safeUrl(uni.data ? (uni.data.apply_url ?? uni.data.website_url) : grant.data?.apply_url)}
      unis={unis.data}
    />
  )
}
