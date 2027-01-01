import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { api, type SearchParams } from '../api/client'
import { Count } from '../components/controls'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { CardSkeletons, Failed, Loading, useTitle } from '../components/states'
import UniversityCard, { SOON } from '../components/UniversityCard'
import { useLang, useT } from '../i18n'
import { countryName } from '../lib/countries'
import { fitParams } from '../lib/fit'
import { isoDate } from '../lib/format'
import { hasScores, profile } from '../lib/profile'
import { useStore } from '../lib/store'

const PER_PAGE = 20
const SORTS = ['grant', 'deadline_asc', 'tuition_asc', 'name'] as const
const CHIPS = ['all', 'fit', 'full', 'soon'] as const
type Chip = (typeof CHIPS)[number]

const oneOf = <T extends string>(allowed: readonly T[], value: string | null) =>
  allowed.find((option) => option === value) ?? allowed[0]

/** Поле поиска: на сервер идём, когда человек перестал печатать. */
function Search({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const t = useT()
  const [text, setText] = useState(value)
  const sent = useRef(value)

  // Адрес поменялся не из этого поля: нажали «Назад» или «Убрать фильтры»
  useEffect(() => {
    if (value === sent.current) return
    sent.current = value
    setText(value)
  }, [value])

  useEffect(() => {
    const q = text.trim()
    if (q === sent.current) return
    const timer = setTimeout(() => {
      sent.current = q
      onChange(q)
    }, 300)
    return () => clearTimeout(timer)
  })

  return (
    <label className="field">
      <Icon name="search" />
      <input
        type="search"
        className="input"
        value={text}
        maxLength={100}
        placeholder={t.catalog.search}
        aria-label={t.catalog.searchLabel}
        enterKeyHint="search"
        onChange={(event) => setText(event.target.value)}
      />
    </label>
  )
}

export default function Catalog() {
  const t = useT()
  const lang = useLang()
  const navigate = useNavigate()
  const me = useStore(profile)
  const [address, setAddress] = useSearchParams()
  useTitle(undefined)

  const chosen = oneOf(CHIPS, address.get('show'))
  const chip = chosen === 'fit' && !hasScores(me) ? 'all' : chosen // без баллов подбирать не по чему
  const sort = oneOf(SORTS, address.get('sort'))
  const country = address.get('country') ?? ''
  const q = address.get('q') ?? ''
  const page = Math.max(1, Math.floor(Number(address.get('page'))) || 1)

  const soon = new Date()
  soon.setDate(soon.getDate() + SOON)
  const chipParams: Record<Chip, SearchParams> = {
    all: {},
    fit: fitParams(me),
    full: { grant: 'full' },
    soon: { deadline_before: isoDate(soon) },
  }
  const params: SearchParams = { ...chipParams[chip], q, country, sort, page, per_page: PER_PAGE }
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['search', params],
    queryFn: () => api.search(params),
    placeholderData: keepPreviousData,
  })
  const { data: meta } = useQuery({ queryKey: ['filters'], queryFn: api.filters })

  // Сколько вузов под каждой кнопкой. Нужен только общий счёт, поэтому просим одну карточку
  const useCount = (name: Chip, enabled = true) =>
    useQuery({
      queryKey: ['count', chipParams[name]],
      queryFn: () => api.search({ ...chipParams[name], per_page: 1 }),
      select: (found) => found.total,
      placeholderData: keepPreviousData,
      enabled,
    }).data
  const counts: Record<Chip, number | undefined> = {
    all: useCount('all'),
    fit: useCount('fit', hasScores(me)),
    full: useCount('full'),
    soon: useCount('soon'),
  }

  const counted = counts.all !== undefined && counts.full !== undefined && (counts.fit !== undefined || !hasScores(me))

  const change = (key: string, value: string) =>
    setAddress(
      (now) => {
        const next = new URLSearchParams(now)
        if (value) next.set(key, value)
        else next.delete(key)
        next.delete('page') // новый фильтр — снова с первой страницы
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  const goTo = (target: number) =>
    setAddress((now) => {
      const next = new URLSearchParams(now)
      if (target > 1) next.set('page', String(target))
      else next.delete('page')
      return next
    })
  const choose = (name: Chip) => {
    if (name === 'fit' && !hasScores(me)) navigate('/profile')
    else change('show', name === 'all' ? '' : name)
  }

  const pageCount = data ? Math.ceil(data.total / PER_PAGE) : 0
  const filtered = !!(q || country || chip !== 'all')
  const beyond = !!data && !isPlaceholderData && page > 1 && page > pageCount
  useEffect(() => {
    if (beyond) goTo(pageCount) // вузов стало меньше, чем страниц в старой ссылке
  })

  const names = (meta?.countries ?? [])
    .map((code) => ({ code, name: countryName(code, lang) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang))

  return (
    <Page
      title={t.catalog.title}
      banner="/photos/university-of-toronto.webp"
      lead={
        // Пока числа в пути, строки не видно, но место занято: шапка не изменит высоту
        <span className={counted ? undefined : 'invisible'}>
          <span className="counts">
            {t.catalog.total(counts.all ?? 10)}, {t.catalog.withGrant(counts.full ?? 5)}.{' '}
          </span>
          <Link to="/profile" className="link">
            {hasScores(me) ? t.catalog.fits(counts.fit ?? 10) : t.catalog.fillIn}
          </Link>
        </span>
      }
    >
      <div className="tools joined">
        <Search value={q} onChange={(value) => change('q', value)} />
        <label className="field">
          <select value={country} aria-label={t.catalog.country} onChange={(event) => change('country', event.target.value)}>
            <option value="">{t.catalog.allCountries}</option>
            {names.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
          <Icon name="down" size={18} />
        </label>
        <label className="field">
          <select
            value={sort}
            aria-label={t.catalog.sort}
            onChange={(event) => change('sort', event.target.value === SORTS[0] ? '' : event.target.value)}
          >
            {SORTS.map((option) => (
              <option key={option} value={option}>
                {t.catalog.sorts[option]}
              </option>
            ))}
          </select>
          <Icon name="down" size={18} />
        </label>
      </div>
      <div className="chips">
        {CHIPS.map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={chip === name} onClick={() => choose(name)}>
            {t.catalog.chips[name]}
            {(name !== 'fit' || hasScores(me)) && <Count value={counts[name]} />}
          </button>
        ))}
      </div>

      {data?.items.some((uni) => uni.data_source === 'sample') && <p className="note demo-note">{t.catalog.demo}</p>}

      {!data && !error && (
        <Loading>
          <CardSkeletons count={6} />
        </Loading>
      )}
      {error && !data && <Failed onRetry={refetch} />}
      {data?.total === 0 && (
        <div className="empty">
          <p>{t.catalog.empty}</p>
          {filtered && (
            <button type="button" className="btn quiet" onClick={() => setAddress({}, { replace: true })}>
              {t.catalog.clear}
            </button>
          )}
        </div>
      )}
      {data && data.total > 0 && (
        <div className={isPlaceholderData ? 'updating' : ''}>
          <div className="cards">
            {data.items.map((uni, place) => (
              <UniversityCard key={uni.id} uni={uni} eager={place < 4} />
            ))}
          </div>
          {pageCount > 1 && (
            <nav className="pages" aria-label={t.catalog.pages}>
              <button type="button" className="btn quiet" disabled={page <= 1} onClick={() => goTo(page - 1)}>
                {t.catalog.prev}
              </button>
              <span>{t.catalog.page(page, pageCount)}</span>
              <button type="button" className="btn quiet" disabled={page >= pageCount} onClick={() => goTo(page + 1)}>
                {t.catalog.next}
              </button>
            </nav>
          )}
        </div>
      )}
    </Page>
  )
}
