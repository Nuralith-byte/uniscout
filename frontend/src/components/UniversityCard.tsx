import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { UniversityCard as Card } from '../api/client'
import { local, useLang, useT } from '../i18n'
import { daysLeft, money } from '../lib/format'
import Cover from './Cover'
import { Fit, Level, StarButton } from './controls'
import { Place } from './Flag'

export const SOON = 30 // дней: столько считаем «скоро»

export function Price({ uni }: { uni: Pick<Card, 'tuition_usd' | 'tuition_from' | 'data_source'> }) {
  const t = useT()
  const lang = useLang()
  if (uni.tuition_usd === null) return <p className="price">{t.card.priceUnknown}</p>
  const free = uni.tuition_usd === 0 && !uni.tuition_from
  const [before, after] = free ? ['', ''] : t.card.price(uni.tuition_from)
  return (
    <p className="price">
      {before}
      <b>{free ? t.card.free : money(uni.tuition_usd, 'USD', lang)}</b>
      {after}
      {uni.data_source === 'sample' && (
        <span className="demo" title={t.common.demoHint}>
          {t.common.demo}
        </span>
      )}
    </p>
  )
}

export default function UniversityCard({ uni, eager, children }: { uni: Card; eager?: boolean; children?: ReactNode }) {
  const t = useT()
  const lang = useLang()
  const left = uni.next_deadline && daysLeft(uni.next_deadline)
  return (
    <article className="card">
      <div className="photo">
        <Cover of={uni} small eager={eager} />
        <span className={`on-photo when ${typeof left === 'number' && left <= SOON ? 'hot' : ''}`}>
          {typeof left === 'number' ? t.common.daysLeft(left) : t.common.dateUnknown}
        </span>
        <Level level={uni.grant_level} />
      </div>
      <StarButton id={uni.id} />
      <div className="text">
        <h3>
          <Link className="whole" to={`/u/${uni.slug}`}>
            {local(uni, 'name', lang)}
          </Link>
        </h3>
        <Place of={uni} />
        <Price uni={uni} />
        <Fit uni={uni} />
        {children && <div className="actions">{children}</div>}
      </div>
    </article>
  )
}
