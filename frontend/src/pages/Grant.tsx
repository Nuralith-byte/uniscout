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
import Page from '../components/Page'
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

  const back = { to: '/grants', name: t.grant.toList }
  if (error && !grant) return <Problem error={error} onRetry={refetch} />
  if (!grant)
    return (
      <Page back={back}>
        <Loading>
          <RowSkeletons count={4} />
        </Loading>
      </Page>
    )

  const [who, how, note] = (['who', 'how', 'note'] as const).map((field) => localLines(grant, field, lang))
  const apply = safeUrl(grant.apply_url)
  const sources = [grant.source_url, ...(grant.extra_sources ?? [])].map(safeUrl).filter((url) => url !== null)
  const expected = grantTiming(grant).state === 'expected'
  const degrees = (grant.degree_levels ?? []).map((name) => t.grants.degrees[name] ?? name)

  return (
    <Page
      back={back}
      place={
        <p className="place">
          {grant.country_code && <Flag code={grant.country_code} />}
          {[grant.country_code ? countryName(grant.country_code, lang) : t.grants.differentCountries, t.grants.providers[grant.provider], ...degrees]
            .filter(Boolean)
            .join(' · ')}
        </p>
      }
      title={title}
      lead={local(grant, 'summary', lang)}
    >
      <div className="split">
        {/* Главное идёт первым: на телефоне сразу видно, что оплачивают и до какого числа */}
        <aside className="panel soft">
          <h2>{t.grant.covers}</h2>
          <Level level={grant.level} />
          {coverTexts(grant, t, lang).length > 0 ? <Covers grant={grant} /> : <p className="note mt-2">{t.grant.coversUnknown}</p>}
          <h2>{t.grant.when}</h2>
          <Timing grant={grant} />
          {expected && <p className="note mt-1">{t.grant.expectedHint}</p>}
          <div className="mt-4">
            <ApplyButton target={{ kind: 'grant', ref: grant.slug }} />
            {apply && (
              <a className="btn quiet" href={apply} target="_blank" rel="noreferrer" onClick={() => api.outboundClick(grant.apply_url!)}>
                {t.grant.apply}
                <Icon name="outside" size={17} />
              </a>
            )}
          </div>
        </aside>
        <div>
          {!grant.is_official_source && <p className="warning">{t.grant.unofficial}</p>}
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
      </div>
      <p className="sources">
        {grant.last_verified_at && `${t.common.checked(fullDate(grant.last_verified_at, lang))}. `}
        {sources.length > 0 && `${sources.length > 1 ? t.common.sources : t.common.source}: `}
        <SourceLinks urls={sources} />
      </p>
    </Page>
  )
}
