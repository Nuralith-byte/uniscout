import type { CSSProperties } from 'react'
import { useLang, useT } from '../i18n'
import { monthShort } from '../lib/format'
import { byMonth, scorePlaces } from '../lib/route'

const R = 42
const LENGTH = 2 * Math.PI * R

/** Кольцо готовности. Число стоит внутри текстом, поэтому само кольцо программе чтения не нужно. */
export function Ring({ done, total }: { done: number; total: number }) {
  const part = total ? done / total : 0
  return (
    <div className="donut">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={R} />
        {part > 0 && <circle className="on" cx="50" cy="50" r={R} strokeDasharray={`${part * LENGTH} ${LENGTH}`} style={{ '--length': LENGTH } as CSSProperties} />}
      </svg>
      <b>{Math.round(part * 100)}%</b>
    </div>
  )
}

/** Сколько сроков в каждом месяце. Ближайший месяц с заявками яркий. */
export function MonthBars({ dates }: { dates: string[] }) {
  const lang = useLang()
  const months = byMonth(dates)
  const most = Math.max(...months.map(({ count }) => count), 1)
  const next = months.findIndex(({ count }) => count > 0)
  return (
    <ol className="bars">
      {months.map(({ month, count }, at) => (
        <li key={month} className={at === next ? 'near' : undefined}>
          <span className="column" style={{ '--high': count / most } as CSSProperties}>
            {count > 0 && <b>{count}</b>}
          </span>
          {monthShort(month, lang)}
          {count === 0 && <span className="sr-only">: 0</span>}
        </li>
      ))}
    </ol>
  )
}

/** Где мой балл среди требований вузов. Чего не хватает, сказано и словами. */
export function ScoreScale({ needs, mine, min, max }: { needs: { name: string; need: number }[]; mine: number | null; min: number; max: number }) {
  const t = useT()
  const { places, mine: at, enough, total } = scorePlaces(needs, mine, min, max)
  const lack = places.filter(({ ok }) => !ok)
  return (
    <>
      <div className="scale" aria-hidden="true">
        {at !== null && <i className="mine" style={{ width: `${at}%` }} />}
        {places.map((place) => (
          <i key={place.need} className={place.ok ? 'need ok' : 'need'} style={{ left: `${place.at}%` }}>
            <span>{place.need}</span>
          </i>
        ))}
      </div>
      <p>
        <b>{mine === null ? t.hub.noScore : t.hub.enough(enough, total)}</b>
        {mine !== null && lack.length > 0 && <small>{t.hub.lack(lack.map(({ need, names }) => `${names.join(', ')} ${need}`).join('; '))}</small>}
      </p>
    </>
  )
}
