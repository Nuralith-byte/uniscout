import { useSearchParams } from 'react-router'
import type { Grant } from '../api/client'
import { useGrants } from '../api/queries'
import { Count } from '../components/controls'
import GrantRow from '../components/GrantRow'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { Failed, Loading, RowSkeletons, useTitle } from '../components/states'
import { useLang, useT } from '../i18n'
import { countryName } from '../lib/countries'
import { sortGrants } from '../lib/deadlines'

const CHIPS = ['all', 'full', 'tuition', 'partial', 'other'] as const
type Chip = (typeof CHIPS)[number]
const DEGREES = ['bachelor', 'master', 'phd']
const ANYWHERE = 'many' // гранты, которые не привязаны к одной стране

const inChip = (grant: Grant, chip: Chip) => chip === 'all' || (chip === 'other' ? !grant.level : grant.level === chip)
const inCountry = (grant: Grant, country: string) =>
  !country || (country === ANYWHERE ? !grant.country_code : grant.country_code === country)
const forDegree = (grant: Grant, degree: string) => !degree || !!grant.degree_levels?.includes(degree)

export default function Grants() {
  const t = useT()
  const lang = useLang()
  const { data, error, refetch } = useGrants()
  const [address, setAddress] = useSearchParams()
  useTitle(t.grants.title)

  const chip = CHIPS.find((name) => name === address.get('level')) ?? 'all'
  const country = address.get('country') ?? ''
  const degree = DEGREES.find((name) => name === address.get('degree')) ?? ''
  const change = (key: string, value: string) =>
    setAddress(
      (now) => {
        const next = new URLSearchParams(now)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true, preventScrollReset: true },
    )

  const inFilters = (data ?? []).filter((grant) => inCountry(grant, country) && forDegree(grant, degree))
  const shown = sortGrants(inFilters.filter((grant) => inChip(grant, chip)))
  const countries = [...new Set((data ?? []).map((grant) => grant.country_code).filter((code) => code !== null))]
    .map((code) => ({ code, name: countryName(code, lang) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang))

  return (
    <Page
      title={t.grants.title}
      lead={<span className={data ? undefined : 'invisible'}>{t.grants.lead(data?.length ?? 29)}</span>} // место занято заранее: шапка не прыгнет
    >
      <div className="tools two">
        <label className="field">
          <select value={country} aria-label={t.grants.where} onChange={(event) => change('country', event.target.value)}>
            <option value="">{t.grants.anywhere}</option>
            {countries.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
            <option value={ANYWHERE}>{t.grants.differentCountries}</option>
          </select>
          <Icon name="down" size={18} />
        </label>
        <label className="field">
          <select value={degree} aria-label={t.grants.degree} onChange={(event) => change('degree', event.target.value)}>
            <option value="">{t.grants.anyDegree}</option>
            {DEGREES.map((name) => (
              <option key={name} value={name}>
                {t.grants.degrees[name]}
              </option>
            ))}
          </select>
          <Icon name="down" size={18} />
        </label>
      </div>
      <div className="chips">
        {CHIPS.map((name) => (
          <button
            key={name}
            type="button"
            className="chip"
            aria-pressed={chip === name}
            onClick={() => change('level', name === 'all' ? '' : name)}
          >
            {t.grants.chips[name]}
            <Count value={data && inFilters.filter((grant) => inChip(grant, name)).length} />
          </button>
        ))}
      </div>

      {!data && !error && (
        <Loading>
          <RowSkeletons count={6} />
        </Loading>
      )}
      {error && !data && <Failed onRetry={refetch} />}
      {data && shown.length === 0 && (
        <div className="empty">
          <p>{t.grants.empty}</p>
          <button type="button" className="btn quiet" onClick={() => setAddress({}, { replace: true })}>
            {t.catalog.clear}
          </button>
        </div>
      )}
      <ul className="grants">
        {shown.map((grant) => (
          <GrantRow key={grant.id} grant={grant} />
        ))}
      </ul>
      {data && <p className="note mt-6">{t.grants.missing}</p>}
    </Page>
  )
}
