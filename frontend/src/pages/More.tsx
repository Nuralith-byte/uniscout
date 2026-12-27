import { MINE, NavItem, SEARCH, TABS } from '../components/Layout'
import { useTitle } from '../components/states'
import { useT } from '../i18n'

/** На телефоне внизу помещается пять вкладок, остальные разделы здесь. */
export default function More() {
  const t = useT()
  useTitle(t.nav.more)
  return (
    <>
      <h1>{t.nav.more}</h1>
      <div className="more-list">
        {[...MINE, ...SEARCH]
          .filter(({ to }) => !TABS.some((tab) => tab.to === to))
          .map((section) => (
            <NavItem key={section.to} {...section} />
          ))}
      </div>
    </>
  )
}
