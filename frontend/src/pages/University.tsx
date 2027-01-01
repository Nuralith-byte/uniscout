import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { api, type Cost, type Deadline, type Requirement } from '../api/client'
import { uniQuery, useAllUnis } from '../api/queries'
import { ApplyButton, CompareButton, Fit, SourceLinks, StarButton } from '../components/controls'
import Cover from '../components/Cover'
import { Place } from '../components/Flag'
import GrantRow from '../components/GrantRow'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { Loading, Problem, RowSkeletons, useTitle } from '../components/states'
import { KeyFacts, SOON } from '../components/UniversityCard'
import { local, useLang, useT } from '../i18n'
import { sortGrants, upcomingFirst } from '../lib/deadlines'
import { dayMonth, daysLeft, fullDate, integer, money } from '../lib/format'
import { safeUrl } from '../lib/links'
import { profile } from '../lib/profile'
import { useStore } from '../lib/store'

const Pair = ({ name, children }: { name: ReactNode; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
)

function Requirements({ of: need }: { of: Requirement }) {
  const t = useT()
  const lang = useLang()
  const me = useStore(profile)
  const has = need.sat_required || need.sat_min || need.ielts_min || need.toefl_ibt_min || need.gpa_min
  const sat = [
    need.sat_min !== null && t.uni.from(String(need.sat_min)),
    need.sat_required && need.sat_required !== 'required' && t.uni.sat[need.sat_required],
  ].filter(Boolean)
  return (
    <>
      {!has && <p className="note">{t.uni.requirementsUnknown}</p>}
      <dl className="pairs">
        {(need.sat_required || need.sat_min) && (
          <Pair name="SAT">
            {sat.length ? sat.join(', ') : t.uni.sat.required}
            {need.sat_p25 && need.sat_p75 && need.sat_required !== 'not_used' && <small>{t.uni.range(need.sat_p25, need.sat_p75)}</small>}
            {me.sat && need.sat_required !== 'not_used' && <small>{t.uni.yours(String(me.sat))}</small>}
          </Pair>
        )}
        {need.ielts_min !== null && (
          <Pair name="IELTS">
            {t.uni.from(String(need.ielts_min))}
            {me.ielts !== null && <small>{t.uni.yours(String(me.ielts))}</small>}
          </Pair>
        )}
        {need.toefl_ibt_min !== null && <Pair name="TOEFL iBT">{t.uni.from(String(need.toefl_ibt_min))}</Pair>}
        {need.gpa_min !== null && <Pair name={t.uni.gpa}>{t.uni.from(String(need.gpa_min))}</Pair>}
        {need.extracurriculars_weight && t.uni.activity[need.extracurriculars_weight] && (
          <Pair name={t.uni.activities}>{t.uni.activity[need.extracurriculars_weight]}</Pair>
        )}
      </dl>
      {local(need, 'notes', lang) && <p className="note mt-3">{local(need, 'notes', lang)}</p>}
    </>
  )
}

function Price({ cost }: { cost: Cost }) {
  const t = useT()
  const lang = useLang()
  if (cost.amount === 0 && !cost.amount_max) return t.card.free
  return (
    <>
      {money(cost.amount, cost.currency, lang)}
      {cost.amount_max !== null && cost.amount_max !== cost.amount && `–${money(cost.amount_max, cost.currency, lang)}`}
      {cost.currency !== 'USD' && !!cost.amount_usd && <small>≈ {money(cost.amount_usd, 'USD', lang)}</small>}
    </>
  )
}

function Deadlines({ of: all }: { of: Deadline[] }) {
  const t = useT()
  const lang = useLang()
  const rounds = upcomingFirst(all)
  const left = rounds.length ? daysLeft(rounds[0].deadline_date) : -1
  return (
    <section className="panel soft">
      <h2>{t.uni.deadlines}</h2>
      {left < 0 && <p>{t.uni.deadlinesUnknown}</p>}
      {left === 0 && <p className="timing hot">{t.common.daysLeft(0)}</p>}
      {left > 0 && (
        <>
          <b className={left <= SOON ? 'big hot' : 'big'}>{integer(left, lang)}</b>
          <p>{t.uni.daysTo(left, dayMonth(rounds[0].deadline_date, lang))}</p>
        </>
      )}
      {rounds.length > 0 && (
        <dl className="pairs mt-4">
          {rounds.map((round) => {
            const [season, year] = (round.intake_term ?? '').split(' ')
            const past = daysLeft(round.deadline_date) < 0
            return (
              <div key={round.round_name + round.deadline_date} className={past ? 'past' : undefined}>
                <dt>
                  {t.rounds[round.round_name] ?? round.round_name}
                  {season && (
                    <small>
                      {t.intakes[season] ?? season} {year}
                    </small>
                  )}
                </dt>
                <dd>
                  {past ? dayMonth(round.deadline_date, lang) : fullDate(round.deadline_date, lang)}
                  {past && <small>{t.uni.passed}</small>}
                </dd>
              </div>
            )
          })}
        </dl>
      )}
    </section>
  )
}

export default function University() {
  const { slug = '' } = useParams()
  const t = useT()
  const lang = useLang()
  const me = useStore(profile)
  const { data: uni, error, refetch } = useQuery(uniQuery(slug))
  const card = useAllUnis().data?.find((one) => one.slug === slug)
  const name = uni && local(uni, 'name', lang)
  useTitle(name)

  if (error && !uni) return <Problem error={error} onRetry={refetch} />
  if (!uni)
    return (
      <Page
        photo={
          <figure>
            <div className="skeleton cover" />
          </figure>
        }
        under={
          <>
            <div className="skeleton mt-4 h-5 w-1/2" />
            <div className="skeleton mt-6 h-11 w-3/5" />
          </>
        }
      >
        <Loading>
          <RowSkeletons count={3} />
        </Loading>
      </Page>
    )

  const need = uni.requirements.find((row) => row.degree_level === 'bachelor') ?? uni.requirements[0]
  const level = need?.degree_level ?? 'bachelor'
  const cost = (type: Cost['cost_type']) => uni.costs.find((row) => row.cost_type === type && row.degree_level === level)
  const apply = safeUrl(uni.apply_url)
  const website = safeUrl(uni.website_url)
  const isDemo = uni.data_source === 'sample'
  const qs = uni.rankings?.qs
  const about = local(uni, 'description', lang)
  const checked = uni.last_verified_at && !isDemo && t.common.checked(fullDate(uni.last_verified_at, lang))
  const sources = [uni, ...uni.requirements, ...uni.costs, ...uni.deadlines]
    .map((row) => safeUrl(row.source_url))
    .filter((url, place, all): url is string => !!url && all.indexOf(url) === place)

  return (
    <Page
      title={name}
      photo={
        <figure>
          <Cover of={uni} alt={name} eager />
          {uni.photo && (
            <figcaption>
              <a className="link" href={safeUrl(uni.photo.source_url) ?? undefined} target="_blank" rel="noreferrer">
                {t.uni.photo(uni.photo.author)}
              </a>
              , {uni.photo.license}
            </figcaption>
          )}
        </figure>
      }
      star={<StarButton id={uni.id} />}
      under={
        <>
          {name !== uni.name_en && (
            <p className="original" lang="en">
              {uni.name_en}
            </p>
          )}
          <Place of={uni} />
          {qs && <p className="note mt-1">{t.uni.qs(qs)}</p>}
          <div className="actions">
            <ApplyButton target={{ kind: 'uni', ref: uni.id }} />
            <CompareButton id={uni.id} />
            {uni.lat !== null && (
              <Link className="btn quiet" to={`/map?u=${uni.slug}`}>
                <Icon name="map" size={18} />
                {t.uni.onMap}
              </Link>
            )}
          </div>
          {card && (
            <div className="glass">
              <KeyFacts uni={card} />
            </div>
          )}
        </>
      }
    >
      {about && <p className="about-uni">{about}</p>}
      {isDemo && <p className="warning">{t.uni.demo}</p>}

      <section className="block" id="grants">
        <h2>{t.uni.grants}</h2>
        {uni.scholarships.length > 0 ? (
          <ul className="grants">
            {sortGrants(uni.scholarships).map((grant) => (
              <GrantRow key={grant.id} grant={grant} sub />
            ))}
          </ul>
        ) : (
          <p className="note">{t.uni.noGrants}</p>
        )}
      </section>

      <div className="columns">
        <Deadlines of={uni.deadlines.filter((round) => round.degree_level === level)} />
        <section className="panel">
          <h2>{t.uni.requirements}</h2>
          {need ? <Requirements of={need} /> : <p className="note">{t.uni.requirementsUnknown}</p>}
          {card && (
            <div className="mt-3">
              <Fit uni={card} />
            </div>
          )}
        </section>
        <section className="panel">
          <h2>{t.uni.money}</h2>
          <dl className="pairs">
            {(['tuition_year', 'living_estimate_year', 'application_fee'] as const).map((type) => {
              const row = cost(type)
              return (
                row && (
                  <Pair key={type} name={t.uni.costs[type]}>
                    <Price cost={row} />
                    {type === 'tuition_year' && me.budget !== null && <small>{t.uni.yourBudget(money(me.budget, 'USD', lang))}</small>}
                  </Pair>
                )
              )
            })}
            {uni.application_system && (
              <Pair name={t.uni.where}>{t.uni.systems[uni.application_system] ?? uni.application_system}</Pair>
            )}
          </dl>
          <div className="actions mt-4">
            {apply && (
              <a className="btn" href={apply} target="_blank" rel="noreferrer" onClick={() => api.outboundClick(uni.apply_url!, uni.id)}>
                {t.uni.apply}
                <Icon name="outside" size={17} />
              </a>
            )}
            {website && (
              <a className="btn quiet" href={website} target="_blank" rel="noreferrer">
                {t.uni.website}
                <Icon name="outside" size={17} />
              </a>
            )}
          </div>
        </section>
      </div>

      {uni.country_scholarships.length > 0 && (
        <section className="block">
          <h2>{t.uni.countryGrants}</h2>
          <p className="note">{t.uni.countryGrantsHint}</p>
          <ul className="grants">
            {sortGrants(uni.country_scholarships).map((grant) => (
              <GrantRow key={grant.id} grant={grant} sub />
            ))}
          </ul>
        </section>
      )}

      {(checked || sources.length > 0) && (
        <p className="sources">
          {checked && `${checked}. `}
          {sources.length > 0 && `${sources.length > 1 ? t.common.sources : t.common.source}: `}
          <SourceLinks urls={sources} />
        </p>
      )}
    </Page>
  )
}
