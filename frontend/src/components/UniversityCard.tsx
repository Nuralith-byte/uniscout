import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { UniversityCard as Card } from '../api/client'
import { local, useLang, useT } from '../i18n'
import { NBSP } from '../i18n/ru'
import { gaps, needs } from '../lib/fit'
import { dayMonth, daysLeft, money } from '../lib/format'
import { hasScores, profile } from '../lib/profile'
import { useStore } from '../lib/store'
import Cover from './Cover'
import { Level, StarButton } from './controls'
import { Place } from './Flag'
import Icon from './Icon'

export const SOON = 30 // дней: столько считаем «скоро»

function Demo() {
  const t = useT()
  return (
    <span className="demo" title={t.common.demoHint}>
      {t.common.demo}
    </span>
  )
}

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
      {uni.data_source === 'sample' && <Demo />}
    </p>
  )
}

/** Главное о вузе четырьмя фактами: грант, цена, баллы и срок. */
function KeyFacts({ uni }: { uni: Card }) {
  const t = useT()
  const lang = useLang()
  const me = useStore(profile)
  const known = hasScores(me)
  const missing = known ? gaps(uni, me) : []
  const short = missing.filter(({ kind }) => kind !== 'budget')
  const { sat, ielts } = needs(uni)
  const asked = [sat && `SAT${NBSP}${sat}+`, ielts && `IELTS${NBSP}${ielts}+`].filter(Boolean).join(', ')
  const left = uni.next_deadline ? daysLeft(uni.next_deadline) : null

  const price = () => {
    if (uni.tuition_usd === null) return <dd className="calm">{t.card.priceUnknown}</dd>
    if (uni.tuition_usd === 0 && !uni.tuition_from) return <dd>{t.card.free}</dd>
    const sum = money(uni.tuition_usd, 'USD', lang)
    return (
      <dd>
        {uni.tuition_from ? t.card.from(sum) : sum}
        <small>{missing.some(({ kind }) => kind === 'budget') ? t.card.overBudget : t.card.withoutGrant}</small>
      </dd>
    )
  }
  const scores = () => {
    if (uni.requirements_unknown) return <dd className="calm">{t.card.unknown}</dd>
    if (!known) return <dd>{asked}</dd>
    if (short.length)
      return (
        <dd className="short">
          <Icon name="close" size={17} />
          {t.card.missing}
          <small>{short.map(({ kind, need }) => `${kind.toUpperCase()} ${need}+`).join(', ')}</small>
        </dd>
      )
    return (
      <dd className="enough">
        <Icon name="check" size={17} />
        {t.card.enough}
        <small>{asked}</small>
      </dd>
    )
  }

  return (
    <dl className="key-facts">
      <div>
        <dt>{t.card.facts.grant}</dt>
        <dd className={uni.grant_level ? undefined : 'calm'}>
          {uni.grant_level ? <Level level={uni.grant_level} /> : t.compare.noGrant}
          {uni.grants_count > 1 && <small>{t.card.grants(uni.grants_count)}</small>}
        </dd>
      </div>
      <div>
        <dt>{t.card.facts.tuition}</dt>
        {price()}
      </div>
      <div>
        <dt>{known || uni.requirements_unknown ? t.card.facts.scores : t.card.facts.needs}</dt>
        {scores()}
      </div>
      <div>
        <dt>{t.card.facts.deadline}</dt>
        {left === null ? (
          <dd className="calm">{t.common.dateUnknown}</dd>
        ) : (
          <dd className={left <= SOON ? 'hot' : undefined}>
            {dayMonth(uni.next_deadline!, lang)}
            <small>{t.common.daysLeft(left)}</small>
          </dd>
        )}
      </div>
    </dl>
  )
}

interface Props {
  uni: Card
  eager?: boolean
  sub?: boolean // карточка стоит под подзаголовком, а не сразу под названием страницы
  children?: ReactNode
}

export default function UniversityCard({ uni, eager, sub, children }: Props) {
  const lang = useLang()
  const Name = sub ? 'h3' : 'h2'
  return (
    <article className="card">
      <div className="card-in">
        <Cover of={uni} small eager={eager} />
        <StarButton id={uni.id} onPhoto />
        <div className="text">
          <Name className="item-name">
            <Link className="whole" to={`/u/${uni.slug}`}>
              {local(uni, 'name', lang)}
            </Link>
          </Name>
          <Place of={uni}>{uni.data_source === 'sample' && <Demo />}</Place>
          <KeyFacts uni={uni} />
          {children && <div className="actions">{children}</div>}
        </div>
      </div>
    </article>
  )
}
