import { useState } from 'react'
import { Link } from 'react-router'
import { useAllUnis, useGrants } from '../api/queries'
import { Count } from '../components/controls'
import Cover from '../components/Cover'
import Flag from '../components/Flag'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { Failed, Loading, RowSkeletons, useTitle } from '../components/states'
import { SOON } from '../components/UniversityCard'
import { local, useLang, useT } from '../i18n'
import { applications } from '../lib/applications'
import { collectDeadlines, type DeadlineItem } from '../lib/deadlines'
import { favorites } from '../lib/favorites'
import { dayMonth, daysLeft, isoDate } from '../lib/format'
import { useStore } from '../lib/store'

const CHIPS = ['mine', 'unis', 'grants'] as const
type Chip = (typeof CHIPS)[number]

const inChip = (item: DeadlineItem, chip: Chip) => (chip === 'mine' ? item.mine : chip === 'unis' ? !!item.uni : !!item.grant)

function Stop({ item }: { item: DeadlineItem }) {
  const t = useT()
  const lang = useLang()
  const { uni, grant } = item
  const left = daysLeft(item.date)
  const hot = left <= SOON && !item.sent && !item.expected
  return (
    <li className={hot ? 'stop hot' : 'stop'}>
      {uni && <Cover of={uni} thumb />}
      {grant && (
        <span className="thumb-flag">{grant.country_code ? <Flag code={grant.country_code} /> : <Icon name="globe" size={22} />}</span>
      )}
      <div className="name">
        <p className="date">
          {dayMonth(item.date, lang)}
          {item.expected && `, ${t.deadlines.expected}`}
        </p>
        <h3>
          <Link className="whole" to={item.to}>
            {uni ? local(uni, 'name', lang) : grant && local(grant, 'title', lang)}
          </Link>
        </h3>
      </div>
      <span className={hot ? 'pill hot' : 'left'}>{item.sent ? t.deadlines.sent : t.common.daysLeft(left)}</span>
    </li>
  )
}

export default function Deadlines() {
  const t = useT()
  const lang = useLang()
  const unis = useAllUnis()
  const grants = useGrants()
  const mine = { favorites: useStore(favorites), applications: useStore(applications) }
  const [picked, setPicked] = useState<Chip>()
  useTitle(t.deadlines.title)

  const all = collectDeadlines({ unis: unis.data ?? [], grants: grants.data ?? [], ...mine })
  const chip = picked ?? (mine.favorites.length + mine.applications.length > 0 ? 'mine' : 'unis')
  const shown = all.filter((item) => inChip(item, chip))
  const months = [...new Set(shown.map((item) => item.date.slice(0, 7)))]
  const ready = unis.data && grants.data
  const failed = (unis.error && !unis.data) || (grants.error && !grants.data)

  return (
    <Page title={t.deadlines.title} lead={t.deadlines.lead}>
      <div className="chips">
        {CHIPS.map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={chip === name} onClick={() => setPicked(name)}>
            {t.deadlines.chips[name]}
            <Count value={ready && all.filter((item) => inChip(item, name)).length} />
          </button>
        ))}
      </div>
      {failed && (
        <Failed
          onRetry={() => {
            unis.refetch()
            grants.refetch()
          }}
        />
      )}
      {!ready && !failed && (
        <Loading>
          <RowSkeletons count={5} />
        </Loading>
      )}
      {ready && shown.length === 0 && <p className="empty">{chip === 'mine' ? t.deadlines.emptyMine : t.deadlines.empty}</p>}
      {ready && shown.length > 0 && (
        <div className="route">
          <p className="now">{t.common.today(dayMonth(isoDate(new Date()), lang))}</p>
          {months.map((month) => (
            <section key={month}>
              <h2>
                {t.deadlines.months[Number(month.slice(5)) - 1]} {month.slice(0, 4)}
              </h2>
              <ul>
                {shown
                  .filter((item) => item.date.startsWith(month))
                  .map((item) => (
                    <Stop key={item.to} item={item} />
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}
