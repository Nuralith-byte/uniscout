import { Link } from 'react-router'
import { useAllUnis } from '../api/queries'
import { ApplyButton, CompareButton } from '../components/controls'
import Icon from '../components/Icon'
import Page from '../components/Page'
import { CardSkeletons, Failed, Loading, useTitle } from '../components/states'
import UniversityCard from '../components/UniversityCard'
import { useT } from '../i18n'
import { compare } from '../lib/compare'
import { favorites } from '../lib/favorites'
import { useStore } from '../lib/store'

export default function Favorites() {
  const t = useT()
  const ids = useStore(favorites)
  const compared = useStore(compare).length
  const { data, error, refetch } = useAllUnis(ids.length > 0)
  const unis = ids.map((id) => data?.find((uni) => uni.id === id)).filter((uni) => uni !== undefined)
  useTitle(t.favorites.title)

  return (
    <Page title={t.favorites.title} lead={ids.length > 0 && t.favorites.lead(ids.length)}>
      {ids.length === 0 ? (
        <div className="empty">
          <p>{t.favorites.empty}</p>
          <Link to="/" className="btn">
            {t.common.toCatalog}
          </Link>
        </div>
      ) : (
        <>
          {compared > 0 && (
            <Link to="/compare" className="btn quiet mb-6">
              <Icon name="compare" size={18} />
              {t.favorites.openCompare}
              <span className="opacity-75">{compared}</span>
            </Link>
          )}
          {error && !data && <Failed onRetry={refetch} />}
          {!data && !error && (
            <Loading>
              <CardSkeletons count={Math.min(ids.length, 6)} />
            </Loading>
          )}
          <div className="cards">
            {unis.map((uni) => (
              <UniversityCard key={uni.id} uni={uni}>
                <ApplyButton target={{ kind: 'uni', ref: uni.id }} small />
                <CompareButton id={uni.id} small />
              </UniversityCard>
            ))}
          </div>
        </>
      )}
    </Page>
  )
}
