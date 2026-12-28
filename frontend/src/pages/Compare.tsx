import { useQueries } from '@tanstack/react-query'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Cost, UniversityCard, UniversityDetail } from '../api/client'
import { uniQuery, useAllUnis } from '../api/queries'
import { Fit, Level } from '../components/controls'
import Cover from '../components/Cover'
import { Place } from '../components/Flag'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { Failed, Loading, RowSkeletons, useTitle } from '../components/states'
import { local, useLang, useT } from '../i18n'
import { compare, COMPARE_MAX, toggleCompare } from '../lib/compare'
import { favorites } from '../lib/favorites'
import { daysLeft, fullDate, money } from '../lib/format'
import { matches } from '../lib/search'
import { useStore } from '../lib/store'

/** Окно выбора: сначала вузы из избранного, потом остальные. */
function Picker({ unis, onClose }: { unis: UniversityCard[]; onClose: () => void }) {
  const t = useT()
  const lang = useLang()
  const starred = useStore(favorites)
  const chosen = useStore(compare)
  const [q, setQ] = useState('')
  const found = unis
    .filter((uni) => !chosen.includes(uni.id) && matches(uni, q))
    .sort((a, b) => Number(starred.includes(b.id)) - Number(starred.includes(a.id)) || local(a, 'name', lang).localeCompare(local(b, 'name', lang), lang))
  return (
    <>
      <header>
        <h2>{t.compare.add}</h2>
        <button type="button" className="icon-btn" aria-label={t.common.close} onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <label className="field">
        <Icon name="search" />
        <input
          type="search"
          className="input"
          value={q}
          placeholder={t.catalog.search}
          aria-label={t.compare.find}
          // На телефоне клавиатура сразу закрыла бы список, поэтому там поле ждёт нажатия
          autoFocus={matchMedia('(pointer: fine)').matches}
          onChange={(event) => setQ(event.target.value)}
        />
      </label>
      <ul>
        {found.map((uni) => (
          <li key={uni.id}>
            <button
              type="button"
              className="choice"
              onClick={() => {
                toggleCompare(uni.id)
                onClose()
              }}
            >
              <Cover of={uni} thumb />
              <span>
                <b>{local(uni, 'name', lang)}</b>
                <Place of={uni} />
              </span>
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="note p-2">{t.compare.none}</li>}
      </ul>
    </>
  )
}

export default function Compare() {
  const t = useT()
  const lang = useLang()
  const ids = useStore(compare)
  const { data: all, error, refetch } = useAllUnis()
  const dialog = useRef<HTMLDialogElement>(null)
  const [picking, setPicking] = useState(false)
  useTitle(t.compare.title)

  const unis = ids.map((id) => all?.find((uni) => uni.id === id)).filter((uni) => uni !== undefined)
  const queries = useQueries({ queries: unis.map((uni) => uniQuery(uni.slug)) })
  const details = queries.map((query) => query.data)
  const lost = queries.filter((query) => query.error && !query.data)

  // Первый раз показываем таблицу целиком, чтобы строки не прыгали. Когда вуз добавят, она уже не исчезнет
  const [opened, setOpened] = useState(false)
  if (!opened && all && queries.every((query) => !query.isPending)) setOpened(true)

  const open = () => {
    setPicking(true)
    dialog.current?.showModal()
  }
  const addButton = (className: string) => (
    <button type="button" className={className} onClick={open}>
      <Icon name="plus" size={18} />
      {t.compare.add}
    </button>
  )

  const prices = unis.map((uni) => uni.tuition_usd).filter((price) => price !== null)
  const lowest = prices.length > 1 ? Math.min(...prices) : null
  const cost = (uni: UniversityDetail | undefined, type: Cost['cost_type']) => {
    const row = uni?.costs.find((one) => one.cost_type === type && one.degree_level === 'bachelor')
    if (!row) return uni ? t.compare.noFee : '…'
    if (row.amount === 0 && !row.amount_max) return t.card.free
    const usd = row.currency !== 'USD' && row.amount_usd !== null
    return usd ? `≈ ${money(row.amount_usd!, 'USD', lang)}` : money(row.amount, row.currency, lang)
  }

  const rows: { name: string; cell: (uni: UniversityCard, detail?: UniversityDetail) => ReactNode; best?: (uni: UniversityCard) => boolean }[] = [
    {
      name: t.compare.rows.grant,
      cell: (uni, detail) => (
        <>
          {uni.grant_level ? <Level level={uni.grant_level} /> : <span className="note">{t.compare.noGrant}</span>}
          {detail?.scholarships.map((grant) => (
            <Link key={grant.id} className="link" to={`/grants/${grant.slug}`}>
              {local(grant, 'title', lang)}
            </Link>
          ))}
        </>
      ),
    },
    {
      name: t.compare.rows.tuition,
      best: (uni) => uni.tuition_usd === lowest,
      cell: (uni) => {
        if (uni.tuition_usd === null) return t.card.priceUnknown
        const free = uni.tuition_usd === 0 && !uni.tuition_from
        const price = free ? t.card.free : `${t.card.price(uni.tuition_from)[0]}${money(uni.tuition_usd, 'USD', lang)}`
        return (
          <>
            {price}
            {uni.tuition_usd === lowest && <small>{t.compare.cheapest}</small>}
          </>
        )
      },
    },
    { name: t.compare.rows.living, cell: (_, detail) => cost(detail, 'living_estimate_year') },
    { name: t.compare.rows.fee, cell: (_, detail) => cost(detail, 'application_fee') },
    {
      name: 'SAT',
      cell: (uni) => {
        const optional = uni.sat_required && uni.sat_required !== 'required' && t.uni.sat[uni.sat_required]
        const score = uni.sat_min ?? uni.sat_p25
        return (
          <>
            {optional || (score ? t.uni.from(String(score)) : '–')}
            {uni.sat_p25 && uni.sat_p75 && uni.sat_required !== 'not_used' && <small>{t.uni.range(uni.sat_p25, uni.sat_p75)}</small>}
          </>
        )
      },
    },
    { name: 'IELTS', cell: (uni) => (uni.ielts_min !== null ? t.uni.from(String(uni.ielts_min)) : '–') },
    {
      name: t.compare.rows.deadline,
      cell: (uni) =>
        uni.next_deadline ? (
          <>
            {fullDate(uni.next_deadline, lang)}
            <small>{t.common.daysLeft(daysLeft(uni.next_deadline))}</small>
          </>
        ) : (
          t.common.dateUnknown
        ),
    },
    {
      name: t.compare.rows.where,
      cell: (_, detail) => (detail ? (t.uni.systems[detail.application_system ?? ''] ?? detail.application_system ?? '–') : '…'),
    },
    { name: t.compare.rows.fit, cell: (uni) => <Fit uni={uni} /> },
  ]

  return (
    <Page title={t.compare.title} lead={t.compare.lead}>
      {error && !all && <Failed onRetry={refetch} />}
      {lost.length > 0 && <Failed onRetry={() => lost.forEach((query) => query.refetch())} />}
      {!opened && !(error && !all) && (
        <Loading>
          <RowSkeletons count={5} />
        </Loading>
      )}
      {opened && unis.length === 0 && (
        <div className="empty">
          <p>{t.compare.empty}</p>
          {addButton('btn')}
        </div>
      )}
      {opened && unis.length > 0 && (
        <>
          <div className="compare-tools">
            {unis.length < COMPARE_MAX && addButton('btn')}
            <button type="button" className="btn quiet" onClick={() => compare.set([])}>
              {t.compare.clear}
            </button>
          </div>
          <div className="compare-wrap" tabIndex={0} role="region" aria-label={t.compare.title}>
            <table className="compare" style={{ '--n': unis.length } as CSSProperties}>
              <thead>
                <tr>
                  <td />
                  {unis.map((uni) => (
                    <th key={uni.id} scope="col" className="uni">
                      <div className="relative">
                        <Cover of={uni} small />
                        <button
                          type="button"
                          className="icon-btn on-photo"
                          aria-label={t.compare.remove(local(uni, 'name', lang))}
                          title={t.compare.remove(local(uni, 'name', lang))}
                          onClick={() => toggleCompare(uni.id)}
                        >
                          <Icon name="close" size={18} />
                        </button>
                      </div>
                      <Link to={`/u/${uni.slug}`}>{local(uni, 'name', lang)}</Link>
                      <Place of={uni} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ name, cell, best }) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    {unis.map((uni, place) => (
                      <td key={uni.id} className={best?.(uni) ? 'best' : undefined}>
                        {cell(uni, details[place])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <dialog
        ref={dialog}
        className="dialog"
        aria-label={t.compare.add}
        onClose={() => setPicking(false)}
        onClick={(event) => event.target === dialog.current && dialog.current.close()}
      >
        {picking && all && <Picker unis={all} onClose={() => dialog.current?.close()} />}
      </dialog>
    </Page>
  )
}
