import type { ReactNode } from 'react'
import { Link } from 'react-router'
import Icon from './Icon'

interface Props {
  /** Пока названия нет, на его месте серая полоса: шапка не прыгнет, когда оно придёт. */
  title?: string
  lead?: ReactNode
  back?: { to: string; name: string }
  star?: ReactNode // звёздочка «в избранное» рядом с названием вуза
  place?: ReactNode // под названием: город вуза, кто платит грант
  under?: ReactNode // ниже всего: кнопки, ссылка, срок
  photo?: ReactNode // у страницы вуза фото под названием, на всю шапку
  banner?: string // широкое фото над каталогом
  children?: ReactNode
}

/** Каждая страница: название, одна-две строки о ней и сразу работа. */
export default function Page({ title, lead, back, star, place, under, photo, banner, children }: Props) {
  const text = (
    <>
      {back && (
        <Link to={back.to} className="back">
          <Icon name="back" size={18} />
          {back.name}
        </Link>
      )}
      {star}
      {title ? <h1 className={title.length > 56 ? 'long' : undefined}>{title}</h1> : <div className="skeleton h-11 w-3/4" />}
      {place}
      {lead && <p className="lead">{lead}</p>}
      {under}
    </>
  )
  return (
    <>
      <header className={photo ? 'head uni' : banner ? 'head banner' : 'head'}>
        {banner && <img src={banner} alt="" loading="lazy" />}
        {photo ? (
          <>
            {photo}
            <div>{text}</div>
          </>
        ) : (
          text
        )}
      </header>
      <div className="sheet">{children}</div>
    </>
  )
}
