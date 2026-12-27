import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/client'
import { useT } from '../i18n'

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
      <p className="note min-h-[21px] mb-4" role="status">
        {slow ? t.common.waking : <span className="sr-only">{t.common.loading}</span>}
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
    <>
      <h1>{t.common.notFound}</h1>
      <p className="lead">{t.common.notFoundHint}</p>
      <Link to="/" className="btn">
        {t.common.toCatalog}
      </Link>
    </>
  )
}

/** Ошибка запроса страницы: такой записи нет или не ответил сервер. */
export function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return error instanceof ApiError && error.status === 404 ? <NotFound /> : <Failed onRetry={onRetry} />
}

export function useTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} | UniScout` : 'UniScout'
  }, [title])
}

export const CardSkeletons = ({ count, big }: { count: number; big?: boolean }) => (
  <div className={big ? 'cards first-big' : 'cards'}>
    {Array.from({ length: count }, (_, i) => (
      <div key={i}>
        <div className="skeleton cover" />
        <div className="skeleton mt-4 h-5 w-3/4" />
        <div className="skeleton mt-2 h-4 w-1/2" />
        <div className="skeleton mt-3 h-5 w-2/5" />
      </div>
    ))}
  </div>
)

export const RowSkeletons = ({ count }: { count: number }) => (
  <div className="grid gap-3">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="skeleton h-24" />
    ))}
  </div>
)
