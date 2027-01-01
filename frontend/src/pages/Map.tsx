import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { UniversityCard } from '../api/client'
import { useAllUnis } from '../api/queries'
import { CompareButton, Fit, Level, StarButton } from '../components/controls'
import Cover from '../components/Cover'
import { Place } from '../components/Flag'
import Icon from '../components/Icon'
import { Failed, Loading, useTitle } from '../components/states'
import { Price } from '../components/UniversityCard'
import { local, useLang, useT } from '../i18n'
import { countryName } from '../lib/countries'
import { gaps } from '../lib/fit'
import { integer } from '../lib/format'
import { distanceKm, HOME, regionOf, REGIONS, roughKm, timeIn, type Region } from '../lib/geo'
import { hasScores, profile } from '../lib/profile'
import { useStore } from '../lib/store'
import type { Pad } from '../lib/view'
import WorldMap, { type MapHandle } from '../map/WorldMap'
import '../styles/map.css'

const NEAR = 50 // км: вуз в самой Астане, расстояние ничего не скажет

/** Расстояние от Астаны и который там час. */
function Far({ uni }: { uni: UniversityCard }) {
  const t = useT()
  const lang = useLang()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 20_000)
    return () => clearInterval(timer)
  }, [])
  const km = uni.lat !== null && uni.lon !== null ? distanceKm(HOME, { lat: uni.lat, lon: uni.lon }) : 0
  const time = timeIn(uni.timezone, now)
  const texts = [
    km >= NEAR && t.map.distance(integer(roughKm(km), lang)),
    time && (time.hours
      ? t.map.timeDiff(time.clock, String(Math.abs(time.hours)).replace('.', lang === 'en' ? '.' : ','), time.hours > 0)
      : t.map.timeSame(time.clock)),
  ].filter(Boolean)
  return <p className="note">{texts.join(' · ')}</p>
}

export default function MapPage() {
  const t = useT()
  const lang = useLang()
  const navigate = useNavigate()
  const me = useStore(profile)
  const [address, setAddress] = useSearchParams()
  const { data, error, refetch } = useAllUnis()
  const [list, setList] = useState<{ title: string; ids: number[]; show: boolean } | null>(null)
  const [region, setRegion] = useState<Region | 'whole' | null>(null)
  const map = useRef<MapHandle>(null)
  const head = useRef<HTMLElement>(null)
  // Карта спрашивает о месте раньше, чем React заполнит ссылку на лист, поэтому идём к нему от шапки
  const stage = () => head.current!.nextElementSibling as HTMLElement
  const card = useRef<HTMLElement>(null)
  const byKeyboard = useRef(false)
  const opener = useRef<Element | null>(null)
  useTitle(t.map.title)

  const onlyFull = address.get('grant') === 'full'
  const onlyFit = address.get('fit') === '1' && hasScores(me)
  const placed = useMemo(() => (data ?? []).filter((uni) => uni.lat !== null && uni.lon !== null), [data])
  const unis = useMemo(
    () => placed.filter((uni) => (!onlyFull || uni.grant_level === 'full') && (!onlyFit || !gaps(uni, me).length)),
    [placed, onlyFull, onlyFit, me],
  )
  const picked = unis.find((uni) => uni.slug === address.get('u'))
  const listed = list && !picked ? unis.filter((uni) => list.ids.includes(uni.id)) : []
  const regions = REGIONS.filter((name) => unis.some((uni) => regionOf(uni.timezone) === name))

  const change = (key: string, value: string | null) =>
    setAddress(
      (now) => {
        const next = new URLSearchParams(now)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  const pick = (uni: UniversityCard | undefined) => change('u', uni?.slug ?? null)
  const close = () => {
    // Фокус был в карточке: возвращаем его на метку, иначе Tab начнёт страницу сначала
    if (card.current?.contains(document.activeElement)) {
      const back = opener.current?.isConnected ? opener.current : stage().querySelector('.world')
      ;(back as HTMLElement).focus({ preventScroll: true })
    }
    setList(null)
    if (picked) pick(undefined)
  }
  const openList = (title: string, some: UniversityCard[], show = false) => {
    if (some.length === 1) return pick(some[0])
    if (picked) pick(undefined)
    setList({ title, ids: some.map((uni) => uni.id), show })
  }

  // Когда список страны уже на экране: карта знает, какое место он занял, и не прячет под ним метки
  useLayoutEffect(() => {
    if (list?.show && listed.length) map.current!.show(listed)
  }, [list])

  // Открыли карточку с клавиатуры: дальше Tab идёт по ней, а не по остальным меткам
  useEffect(() => {
    if (byKeyboard.current) card.current?.focus()
    byKeyboard.current = false
  }, [picked?.id, list])

  const pad = (): Pad => {
    const box = stage().getBoundingClientRect()
    const open = stage().querySelector('.map-card')?.getBoundingClientRect()
    const across = open && open.width > box.width * 0.6 // на телефоне карточка во всю ширину, на компьютере сбоку
    return {
      top: 44,
      right: 68,
      bottom: (across ? box.bottom - open.top : 24) + 48,
      left: (open && !across ? open.right - box.left : 0) + 44,
    }
  }

  return (
    <div
      className="map-page"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close()
      }}
    >
      <header className="head map-head" ref={head}>
        <div>
          <h1>{t.map.title}</h1>
          <p className="note">{t.map.hint}</p>
        </div>
        <div className="map-tools">
          {regions.length > 1 && (
            <div className="segmented" role="group" aria-label={t.map.title}>
              {(['whole', ...regions] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={region === name}
                  onClick={() => {
                    if (name === 'whole') map.current!.whole()
                    else map.current!.show(unis.filter((uni) => regionOf(uni.timezone) === name))
                    setRegion(name)
                  }}
                >
                  {name === 'whole' ? t.map.whole : t.map.regions[name]}
                </button>
              ))}
            </div>
          )}
          <div className="chips">
            <button type="button" className="chip full" aria-pressed={onlyFull} onClick={() => change('grant', onlyFull ? null : 'full')}>
              {t.map.onlyFull}
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={onlyFit}
              onClick={() => (hasScores(me) ? change('fit', onlyFit ? null : '1') : navigate('/profile'))}
            >
              {t.map.fit}
            </button>
          </div>
        </div>
      </header>

      <div className="sheet map-stage">
        <WorldMap
          ref={map}
          unis={unis}
          picked={picked}
          pad={pad}
          onPick={(some, { detail }) => {
            byKeyboard.current = detail === 0
            opener.current = document.activeElement
            openList(t.map.unisIn(some.length), some)
          }}
          onCountry={(code) => {
            opener.current = null
            openList(countryName(code, lang), unis.filter((uni) => uni.country_code === code), true)
          }}
          onEmpty={close}
          onMove={() => region && setRegion(null)}
        />

        {(!data || !unis.length) && (
          <div className="map-news">
            {!data && !error && <Loading />}
            {!data && error && <Failed onRetry={refetch} />}
            {data && <p role="status">{t.map.empty}</p>}
          </div>
        )}

        <div className="map-zoom">
          <button type="button" aria-label={t.map.zoomIn} title={t.map.zoomIn} onClick={() => map.current!.zoom(1.8)}>
            <Icon name="plus" />
          </button>
          <button type="button" aria-label={t.map.zoomOut} title={t.map.zoomOut} onClick={() => map.current!.zoom(1 / 1.8)}>
            <Icon name="minus" />
          </button>
        </div>

        {(picked || listed.length > 0) && (
          <section
            className={picked ? 'map-card' : 'map-card listed'}
            ref={card}
            tabIndex={-1}
            aria-label={picked ? local(picked, 'name', lang) : list!.title}
          >
            <button type="button" className="icon-btn shut" aria-label={t.common.close} onClick={close}>
              <Icon name="close" />
            </button>
            {picked ? (
              <>
                <div className="photo">
                  <Cover of={picked} small eager />
                  <Level level={picked.grant_level} />
                </div>
                <div className="text">
                  <h2>
                    <Link to={`/u/${picked.slug}`}>{local(picked, 'name', lang)}</Link>
                  </h2>
                  <Place of={picked} />
                  <Far uni={picked} />
                  <Price uni={picked} />
                  <Fit uni={picked} />
                </div>
                <div className="actions">
                  <Link to={`/u/${picked.slug}`} className="btn small">
                    {t.map.details}
                  </Link>
                  <CompareButton id={picked.id} small />
                  <StarButton id={picked.id} />
                </div>
              </>
            ) : (
              <>
                <h2>{list!.title}</h2>
                <ul>
                  {listed.map((uni) => (
                    <li key={uni.id}>
                      <button type="button" onClick={() => pick(uni)}>
                        <Cover of={uni} thumb />
                        <span>
                          <b>{local(uni, 'name', lang)}</b>
                          <Level level={uni.grant_level} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
