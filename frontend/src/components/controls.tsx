import { Fragment, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import type { GrantLevel, UniversityCard } from '../api/client'
import { useLang, useT } from '../i18n'
import { addApplication, applications, isSame, type Target } from '../lib/applications'
import { compare, COMPARE_MAX, toggleCompare } from '../lib/compare'
import { favorites, toggleFavorite } from '../lib/favorites'
import { gaps } from '../lib/fit'
import { money } from '../lib/format'
import { siteNames } from '../lib/links'
import { hasScores, profile } from '../lib/profile'
import { useStore } from '../lib/store'
import Icon from './Icon'

export function StarButton({ id, onPhoto }: { id: number; onPhoto?: boolean }) {
  const t = useT()
  const on = useStore(favorites).includes(id)
  return (
    <button
      type="button"
      className={onPhoto ? 'icon-btn star on-photo' : 'icon-btn star'}
      aria-pressed={on}
      aria-label={t.card.favorite}
      title={on ? t.card.unfavorite : t.card.favorite}
      onClick={() => toggleFavorite(id)}
    >
      <Icon name="star" />
    </button>
  )
}

/** «Добавить в заявки» кладёт туда вуз или грант, после этого кнопка ведёт к ним. */
export function ApplyButton({ target, small, quiet, onAdded }: { target: Target; small?: boolean; quiet?: boolean; onAdded?: () => void }) {
  const t = useT()
  const link = useRef<HTMLAnchorElement>(null)
  const size = small ? ' small' : ''
  const add = (event: MouseEvent<HTMLButtonElement>) => {
    const before = event.currentTarget.getBoundingClientRect().top
    flushSync(() => addApplication(target)) // нажатая кнопка исчезает, поэтому фокус клавиатуры переносим сами
    if (onAdded) return onAdded()
    if (!link.current) return
    // От новой заявки вырастает план агента, а он выше. Safari прокрутку не поправит, и карточка ушла бы из-под пальца
    scrollBy(0, link.current.getBoundingClientRect().top - before)
    link.current.focus({ preventScroll: true })
  }
  if (useStore(applications).some((app) => isSame(app, target)))
    return (
      <Link ref={link} to="/applications" className={`btn quiet${size}`}>
        <Icon name="check" size={17} />
        {t.card.applied}
      </Link>
    )
  return (
    <button type="button" className={`btn${quiet ? ' quiet' : ''}${size}`} onClick={add}>
      {t.card.apply}
    </button>
  )
}

export function CompareButton({ id, small }: { id: number; small?: boolean }) {
  const t = useT()
  const ids = useStore(compare)
  const [refused, setRefused] = useState(false)
  const on = ids.includes(id)
  return (
    <>
      <button
        type="button"
        className={`btn quiet${small ? ' small' : ''}`}
        aria-pressed={on}
        onClick={() => setRefused(!toggleCompare(id))}
      >
        {on && <Icon name="check" size={17} />}
        {on ? t.card.compared : t.card.compare}
      </button>
      {refused && !on && ids.length >= COMPARE_MAX && (
        <p className="note w-full" role="status">
          {t.card.compareFull}
        </p>
      )}
    </>
  )
}

/** Число на кнопке-фильтре. Пока оно в пути, место под две цифры уже занято: кнопки не сдвинутся. */
export const Count = ({ value }: { value: number | undefined }) => <span>{value ?? '\u2007\u2007'}</span>

/** Откуда данные: названия сайтов ссылками. */
export const SourceLinks = ({ urls }: { urls: string[] }) =>
  siteNames(urls).map((name, i) => (
    <Fragment key={name}>
      <a className="link" href={urls[i]} target="_blank" rel="noreferrer">
        {name}
      </a>{' '}
    </Fragment>
  ))

export function Level({ level }: { level: GrantLevel | null }) {
  const t = useT()
  return level && <span className={`level ${level}`}>{t.levels[level]}</span>
}

/** Подходит вуз под баллы и бюджет или чего не хватает. Без указанных баллов молчим. */
export function Fit({ uni }: { uni: UniversityCard }) {
  const t = useT()
  const lang = useLang()
  const me = useStore(profile)
  const missing = hasScores(me) ? gaps(uni, me) : []
  if (missing.length) {
    const texts = missing.map(({ kind, need }) =>
      kind === 'budget'
        ? [t.card.gapBudget, need !== null && money(need, 'USD', lang)].filter(Boolean).join(' ')
        : `${kind.toUpperCase()} ${need}`,
    )
    return (
      <p className="fit no">
        <Icon name="close" size={17} />
        {t.card.missing}: {texts.join(', ')}
      </p>
    )
  }
  if (uni.requirements_unknown) return <p className="note">{t.card.unknown}</p>
  if (!hasScores(me)) return null
  return (
    <p className="fit yes">
      <Icon name="check" size={17} />
      {t.card.fits}
    </p>
  )
}
