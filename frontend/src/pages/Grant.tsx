import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { api } from '../api/client'
import { grantQuery } from '../api/queries'
import { ApplyButton, Level, SourceLinks } from '../components/controls'
import Cover from '../components/Cover'
import Flag from '../components/Flag'
import { Covers, coverTexts, Timing } from '../components/GrantRow'
import Icon from '../components/Icon'
import { Loading, Problem, RowSkeletons, useTitle } from '../components/states'
import { local, localLines, useLang, useT } from '../i18n'
import { countryName } from '../lib/countries'
import { grantTiming } from '../lib/deadlines'
import { fullDate } from '../lib/format'
import { safeUrl } from '../lib/links'

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="block">
    <h2>{title}</h2>
    {children}
  </section>
)

export default function Grant() {
  const { slug = '' } = useParams()
  const t = useT()
  const lang = useLang()
  const { data: grant, error, refetch } = useQuery(grantQuery(slug))
  const title = grant && local(grant, 'title', lang)
  useTitle(title)

  if (error && !grant) return <Problem error={error} onRetry={refetch} />
  if (!grant)
    return (
      <Loading>
        <RowSkeletons count={4} />
      </Loading>
    )

  const [who, how, note] = (['who', 'how', 'note'] as const).map((field) => localLines(grant, field, lang))
  const apply = safeUrl(grant.apply_url)
  const sources = [grant.source_url, ...(grant.extra_sources ?? [])].map(safeUrl).filter((url) => url !== null)
  const expected = grantTiming(grant).state === 'expected'
  const degrees = (grant.degree_levels ?? []).map((name) => t.grants.degrees[name] ?? name)

  return (
    <article>
      <Link to="/grants" className="back">
        <Icon name="back" size={18} />
        {t.grant.toList}
      </Link>
      <div className="grant-head">
        <div>
          <p className="place">
            {grant.country_code && <Flag code={grant.country_code} />}
            {[grant.country_code ? countryName(grant.country_code, lang) : t.grants.differentCountries, t.grants.providers[grant.provider], ...degrees]
              .filter(Boolean)
              .join(', ')}
          </p>
          <h1>{title}</h1>
          <p className="summary">{local(grant, 'summary', lang)}</p>
          {!grant.is_official_source && <p className="warning mt-5">{t.grant.unofficial}</p>}
          {who.length > 0 && (
            <Block title={t.grant.who}>
              <ul className="points">
                {who.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </Block>
          )}
          {how.length > 0 && (
            <Block title={t.grant.how}>
              <ol className="steps">
                {how.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
            </Block>
          )}
          {note.length > 0 && (
            <Block title={t.grant.note}>
              <ul className="points">
                {note.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </Block>
          )}
          {grant.universities.length > 0 && (
            <Block title={t.grant.unis}>
              <div className="where">
                {grant.universities.map((uni) => (
                  <Link key={uni.id} to={`/u/${uni.slug}`}>
                    <Cover of={uni} thumb />
                    {local(uni, 'name', lang)}
                  </Link>
                ))}
              </div>
            </Block>
          )}
        </div>
        <aside className="panel soft">
          <h2>{t.grant.covers}</h2>
          {coverTexts(grant, t, lang).length > 0 ? <Covers grant={grant} /> : <p className="note mb-4">{t.grant.coversUnknown}</p>}
          <Level level={grant.level} />
          <h2>{t.grant.when}</h2>
          <Timing grant={grant} />
          {expected && <p className="note mt-1">{t.grant.expectedHint}</p>}
          <div className="mt-4">
            <ApplyButton target={{ kind: 'grant', ref: grant.slug }} />
            {apply && (
              <a className="btn quiet on-soft" href={apply} target="_blank" rel="noreferrer" onClick={() => api.outboundClick(grant.apply_url!)}>
                {t.grant.apply}
                <Icon name="outside" size={17} />
              </a>
            )}
          </div>
        </aside>
      </div>
      <p className="sources">
        {grant.last_verified_at && `${t.common.checked(fullDate(grant.last_verified_at, lang))}. `}
        {sources.length > 0 && `${sources.length > 1 ? t.common.sources : t.common.source}: `}
        <SourceLinks urls={sources} />
      </p>
    </article>
  )
}
