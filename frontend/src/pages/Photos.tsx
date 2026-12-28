import { useAllUnis } from '../api/queries'
import Cover from '../components/Cover'
import Page from '../components/Page'
import { Failed, Loading, RowSkeletons, useTitle } from '../components/states'
import { local, useLang, useT } from '../i18n'
import { safeUrl } from '../lib/links'

/** Лицензии фотографий требуют указать автора, лицензию и ссылку на оригинал. */
export default function Photos() {
  const t = useT()
  const lang = useLang()
  const { data, error, refetch } = useAllUnis()
  useTitle(t.credits.title)
  return (
    <Page title={t.credits.title} lead={t.credits.lead}>
      {error && !data && <Failed onRetry={refetch} />}
      {!data && !error && (
        <Loading>
          <RowSkeletons count={5} />
        </Loading>
      )}
      <ul className="credits">
        {data?.map((uni) => {
          if (!uni.photo) return null
          const { author, license, license_url, source_url } = uni.photo
          const licensePage = safeUrl(license_url)
          return (
            <li key={uni.id}>
              <Cover of={uni} thumb />
              <p>
                <b className="font-semibold">{local(uni, 'name', lang)}</b>
                <br />
                {author},{' '}
                {licensePage ? (
                  <a className="link" href={licensePage} target="_blank" rel="noreferrer">
                    {license}
                  </a>
                ) : (
                  license
                )}
                ,{' '}
                <a className="link" href={safeUrl(source_url) ?? undefined} target="_blank" rel="noreferrer">
                  {t.credits.original}
                </a>
              </p>
            </li>
          )
        })}
      </ul>
      <p className="note mt-8">{t.credits.more}</p>
    </Page>
  )
}
