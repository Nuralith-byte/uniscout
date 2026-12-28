import { Link } from 'react-router'
import type { Grant } from '../api/client'
import { local, useLang, useT, type Lang } from '../i18n'
import type { Dict } from '../i18n/ru'
import { grantTiming } from '../lib/deadlines'
import { daysLeft, money, shortDate } from '../lib/format'
import { Level } from './controls'
import Flag from './Flag'
import Icon from './Icon'
import { SOON } from './UniversityCard'

/** Что оплачивает грант, словами: учёба, стипендия €992 в месяц, перелёт. */
export function coverTexts({ coverage: c }: Grant, t: Dict, lang: Lang): string[] {
  if (!c) return []
  const stipend = () => {
    if (!c.stipend || c.stipend === true) return t.covers.stipend
    const { amount, amount_max, currency, period } = c.stipend
    const sum = money(amount, currency, lang) + (amount_max ? `–${money(amount_max, currency, lang)}` : '')
    return t.covers.stipendAmount(sum, period)
  }
  return [
    c.tuition && (c.tuition === 'full' ? t.covers.tuition : t.covers.tuitionPart),
    c.stipend && stipend(),
    c.housing && (c.housing === true ? t.covers.housing : t.covers.housingMaybe),
    c.flight && t.covers.flight,
    c.insurance && t.covers.insurance,
    c.visa && t.covers.visa,
    c.books && t.covers.books,
    c.language_year && t.covers.languageYear,
  ].filter((text): text is string => !!text)
}

export function Covers({ grant }: { grant: Grant }) {
  const texts = coverTexts(grant, useT(), useLang())
  return (
    texts.length > 0 && (
      <ul className="covers">
        {texts.map((text) => (
          <li key={text}>
            <Icon name="check" size={15} />
            {text}
          </li>
        ))}
      </ul>
    )
  )
}

/** Когда подавать: сколько дней осталось и до какого числа, либо почему даты нет. */
export function Timing({ grant }: { grant: Grant }) {
  const t = useT()
  const lang = useLang()
  const timing = grantTiming(grant)
  if (!('date' in timing)) return <p className="timing calm">{t.grants[timing.state]}</p>
  const date = (iso: string) => shortDate(iso, lang)
  if (timing.state === 'open') {
    const left = daysLeft(timing.date)
    return (
      <p className={left <= SOON ? 'timing hot' : 'timing'}>
        {t.common.daysLeft(left)}
        <small>{t.grants.open(date(timing.date))}</small>
      </p>
    )
  }
  const expected = timing.state === 'expected'
  if (timing.opens) return <p className="timing calm">{(expected ? t.grants.opensExpected : t.grants.opens)(date(timing.opens))}</p>
  return <p className="timing calm">{(expected ? t.grants.expected : t.grants.open)(date(timing.date))}</p>
}

/** sub: строка стоит под подзаголовком, а не сразу под названием страницы. */
export default function GrantRow({ grant, sub }: { grant: Grant; sub?: boolean }) {
  const lang = useLang()
  const Name = sub ? 'h3' : 'h2'
  return (
    <li className="grant">
      {grant.country_code ? (
        <Flag code={grant.country_code} />
      ) : (
        <span className="many">
          <Icon name="globe" size={18} />
        </span>
      )}
      <div>
        <Name className="item-name">
          <Link className="whole" to={`/grants/${grant.slug}`}>
            {local(grant, 'title', lang)}
          </Link>
        </Name>
        <p className="summary">{local(grant, 'summary', lang)}</p>
        <Covers grant={grant} />
      </div>
      <div className="side-info">
        <Level level={grant.level} />
        <Timing grant={grant} />
      </div>
    </li>
  )
}
