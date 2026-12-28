import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/client'
import { useT } from '../i18n'
import Page from './Page'

/** Место для страницы, пока данные в пути. Бесплатный сервер может просыпаться до минуты — предупреждаем. */
export function Loading({ children }: { children?: ReactNode }) {
  const t = useT()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div aria-busy="true">
      <p className={slow ? 'note mb-4' : 'sr-only'} role="status">
        {slow ? t.common.waking : t.common.loading}
      </p>
      {children}
    </div>
  )
}

export function Failed({ onRetry }: { onRetry: () => void }) {
  const t = useT()
  return (
    <div className="empty" role="alert">
      <p>{t.common.failed}</p>
      <button type="button" className="btn" onClick={onRetry}>
        {t.common.retry}
      </button>
    </div>
  )
}

export function NotFound() {
  const t = useT()
  useTitle(t.common.notFound)
  return (
    <Page title={t.common.notFound} lead={t.common.notFoundHint}>
      <Link to="/" className="btn">
        {t.common.toCatalog}
      </Link>
    </Page>
  )
}

/** Страница не открылась совсем: шапка остаётся, на листе кнопка «Попробовать ещё раз». */
export function Broken({ onRetry }: { onRetry: () => void }) {
  return (
    <Page title={useT().common.broken}>
      <Failed onRetry={onRetry} />
    </Page>
  )
}

/** Ошибка запроса страницы: такой записи нет или не ответил сервер. */
export function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return error instanceof ApiError && error.status === 404 ? <NotFound /> : <Broken onRetry={onRetry} />
}

export function useTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} | UniScout` : 'UniScout'
  }, [title])
}

export const CardSkeletons = ({ count }: { count: number }) => (
  <div className="cards">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="card">
        <div className="card-in">
          <div className="skeleton cover" />
          <div className="text">
            <div className="skeleton h-6 w-4/5" />
            <div className="skeleton mt-2 h-5 w-1/2" />
            <div className="key-facts">
              {Array.from({ length: 4 }, (_, fact) => (
                <div key={fact} className="skeleton h-[58px]" />
              ))}
            </div>
          </div>
        </div>
      </div>
    ))}
  </div>
)

export const RowSkeletons = ({ count }: { count: number }) => (
  <div className="grid gap-3">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="skeleton h-24 rounded-[22px]" />
    ))}
  </div>
)
