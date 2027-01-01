import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useAllUnis, useGrants } from '../api/queries'
import { LANGS, language, local, useLang, useT } from '../i18n'
import type { Dict } from '../i18n/ru'
import { applications } from '../lib/applications'
import { compare } from '../lib/compare'
import { collectDeadlines } from '../lib/deadlines'
import { favorites } from '../lib/favorites'
import { dayMonth, daysLeft } from '../lib/format'
import { useStore } from '../lib/store'
import { toggleTheme, useTheme } from '../lib/theme'
import Icon, { type IconName } from './Icon'

const IS_TEST = import.meta.env.VITE_SITE === 'test'

type Section = { to: string; icon: IconName; name: keyof Dict['nav'] }
export const SEARCH: Section[] = [
  { to: '/', icon: 'catalog', name: 'catalog' },
  { to: '/grants', icon: 'grants', name: 'grants' },
  { to: '/map', icon: 'map', name: 'map' },
  { to: '/compare', icon: 'compare', name: 'compare' },
]
export const MINE: Section[] = [
  { to: '/agent', icon: 'agent', name: 'agent' },
  { to: '/letters', icon: 'letter', name: 'letters' },
  { to: '/favorites', icon: 'star', name: 'favorites' },
  { to: '/applications', icon: 'send', name: 'applications' },
  { to: '/deadlines', icon: 'calendar', name: 'deadlines' },
  { to: '/profile', icon: 'person', name: 'profile' },
]
export const TABS: Section[] = [
  { to: '/', icon: 'catalog', name: 'catalog' },
  { to: '/grants', icon: 'grants', name: 'grants' },
  { to: '/favorites', icon: 'star', name: 'favoritesShort' },
  { to: '/applications', icon: 'send', name: 'applicationsShort' },
  { to: '/more', icon: 'more', name: 'more' },
]

export function NavItem({ to, icon, name }: Section) {
  const t = useT()
  const counts: Record<string, number> = {
    '/compare': useStore(compare).length,
    '/favorites': useStore(favorites).length,
    '/applications': useStore(applications).length,
  }
  return (
    <NavLink to={to} end={to === '/'} className="nav-item">
      <Icon name={icon} />
      {t.nav[name]}
      {counts[to] > 0 && <span className="nav-count">{counts[to]}</span>}
    </NavLink>
  )
}

export function LanguageSwitch() {
  const t = useT()
  const lang = useLang()
  return (
    <div className="segmented" role="group" aria-label={t.site.language}>
      {LANGS.map(({ code, short, name }) => (
        <button key={code} type="button" lang={code} title={name} aria-pressed={code === lang} onClick={() => language.set(code)}>
          {short}
        </button>
      ))}
    </div>
  )
}

export function ThemeButton() {
  const t = useT()
  const dark = useTheme() === 'dark'
  const label = dark ? t.site.toLight : t.site.toDark
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} onClick={toggleTheme}>
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  )
}

/** Знак: буква U, концы которой завиты, как қошқар мүйіз. */
const Logo = () => (
  <Link to="/" className="logo" aria-label="UniScout">
    <svg viewBox="-21.5 -7.7 43 26.2" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
      <path d="M7.8 0v9A7.8 7.8 0 0 1-7.8 9V0m15.6 0a6 6 0 0 1 12 0 3 3 0 0 1-6 0M-7.8 0a6 6 0 0 0-12 0 3 3 0 0 0 6 0" />
    </svg>
    <span>UniScout</span>
    {IS_TEST && <span className="test-tag">TEST</span>}
  </Link>
)

/** Самая близкая дата из избранного и неотправленных заявок. */
function NextDeadline() {
  const t = useT()
  const lang = useLang()
  const mine = { favorites: useStore(favorites), applications: useStore(applications) }
  const any = mine.favorites.length + mine.applications.length > 0
  const { data: unis } = useAllUnis(any)
  const { data: grants } = useGrants(any)
  if (!unis || !grants) return null // ждём всё сразу: иначе сначала мелькнёт не та дата
  const next = collectDeadlines({ unis, grants, ...mine }).find((item) => item.mine && !item.sent)
  if (!next) return null
  const { uni, grant } = next
  return (
    <Link to={next.to} className="next">
      <small>{t.nav.nearest}</small>
      <b>{uni ? (uni.short_name ?? local(uni, 'name', lang)) : grant && local(grant, 'title', lang)}</b>
      <small>
        {dayMonth(next.date, lang)}, {next.expected ? t.deadlines.expected : t.common.daysLeft(daysLeft(next.date))}
      </small>
    </Link>
  )
}

export default function Layout() {
  const t = useT()
  const lang = useLang()
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const shown = useRef(pathname)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  // Открылась новая страница: программа чтения с экрана и клавиша Tab начинают с неё, а не с меню
  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <>
      <a href="#main" className="skip btn">
        {t.nav.skip}
      </a>
      {IS_TEST && (
        <p className="test-strip">
          {t.site.test} <span>{t.site.testHint}</span>
        </p>
      )}
      <div className="shell">
        <aside className="side">
          <Logo />
          <nav aria-label={t.nav.label}>
            <p className="nav-group">{t.nav.search}</p>
            {SEARCH.map((section) => (
              <NavItem key={section.to} {...section} />
            ))}
            <p className="nav-group">{t.nav.mine}</p>
            {MINE.map((section) => (
              <NavItem key={section.to} {...section} />
            ))}
          </nav>
          <NextDeadline />
          <div className="side-bottom">
            <LanguageSwitch />
            <ThemeButton />
          </div>
        </aside>
        <div className="content">
          <header className="top">
            <Logo />
            <div>
              <LanguageSwitch />
              <ThemeButton />
            </div>
          </header>
          <main id="main" ref={main} tabIndex={-1}>
            <Outlet />
          </main>
          <footer className="footer">
            <p>
              {t.site.about} {t.site.check}
            </p>
            <nav>
              <Link to="/photos" className="link alone">
                {t.site.credits}
              </Link>
            </nav>
          </footer>
        </div>
      </div>
      <nav className="tabbar" aria-label={t.nav.label}>
        {TABS.map(({ to, icon, name }) => (
          <NavLink key={to} to={to} end={to === '/'} className="tab">
            <i>
              <Icon name={icon} size={22} />
            </i>
            {t.nav[name]}
          </NavLink>
        ))}
      </nav>
      <ScrollRestoration />
    </>
  )
}
