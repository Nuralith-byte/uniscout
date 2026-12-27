import { useState, type CSSProperties } from 'react'
import type { UniversityCard } from '../api/client'

type Pictured = Pick<UniversityCard, 'id' | 'name_en' | 'photo'> & { short_name?: string | null }

interface Props {
  of: Pictured
  alt?: string
  small?: boolean // в карточке: файл поменьше
  thumb?: boolean // в строке списка и на карте: самый лёгкий файл
  eager?: boolean // видна сразу при открытии: не откладывать загрузку
}

/** Короткое имя вуза или первые буквы названия: показываем, если фотографии нет. */
const initials = (uni: Pictured) =>
  uni.short_name ?? uni.name_en.split(/\s+/).filter((word) => /^[A-Z]/.test(word)).map((word) => word[0]).join('').slice(0, 4)

export default function Cover({ of: uni, alt = '', small, thumb, eager }: Props) {
  const [broken, setBroken] = useState<string | null>(null)
  const url = uni.photo && uni.photo.url !== broken ? uni.photo.url : null
  const text = initials(uni)
  // --word: длина самого длинного слова, по ней стили подбирают размер букв
  const vars = { '--hue': (uni.id * 47) % 360, '--word': Math.max(...text.split(/\s+/).map((word) => word.length), 1) }
  return (
    <div className={thumb ? 'cover thumb' : 'cover'} style={vars as CSSProperties}>
      {url ? (
        <img
          src={url.replace(/\.webp$/, thumb ? '-xs.webp' : small ? '-s.webp' : '.webp')}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setBroken(url)}
        />
      ) : (
        <span aria-hidden="true">{text}</span>
      )}
    </div>
  )
}
