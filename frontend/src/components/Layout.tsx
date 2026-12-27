import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useAllUnis, useGrants } from '../api/queries'
import { LANGS, language, local, useLang, useT } from '../i18n'
import type { Dict } from '../i18n/ru'
import { applications } from '../lib/applications'
import { compare } from '../lib/compare'
import { collectDeadlines } from '../lib/deadlines'
import { favorites } from '../lib/favorites'
import { daysLeft } from '../lib/format'
import { useStore } from '../lib/store'
import { toggleTheme, useTheme } from '../lib/theme'
import Cover from './Cover'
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

const Logo = () => (
  <Link to="/" className="logo" aria-label="UniScout">
    <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden="true">
      <path d="M6 5v10a9 9 0 0 0 18 0v-1" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
      <circle cx="24" cy="5" r="4" fill="var(--accent)" />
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
      {uni && <Cover of={uni} small />}
      <p>
        <small>{t.nav.nearest}</small>
        <b>{uni ? local(uni, 'name', lang) : grant && local(grant, 'title', lang)}</b>
        <small>{next.expected ? t.deadlines.expected : t.common.daysLeft(daysLeft(next.date))}</small>
      </p>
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
              <Link to="/photos" className="link">
                {t.site.credits}
              </Link>
            </nav>
          </footer>
        </div>
      </div>
      <nav className="tabbar" aria-label={t.nav.label}>
        {TABS.map(({ to, icon, name }) => (
          <NavLink key={to} to={to} end={to === '/'} className="tab">
            <Icon name={icon} size={22} />
            {t.nav[name]}
          </NavLink>
        ))}
      </nav>
      <ScrollRestoration />
    </>
  )
}
