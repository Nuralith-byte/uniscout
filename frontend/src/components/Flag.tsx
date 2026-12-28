import type { ReactNode } from 'react'
import { local, useLang } from '../i18n'
import { countryName } from '../lib/countries'

const FILES = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/*.svg', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
})

export default function Flag({ code }: { code: string }) {
  const src = FILES[`/node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`]
  return src ? <img className="flag" src={src} alt="" width={20} height={15} /> : null
}

type City = { country_code: string; city: string | null; city_ru: string | null; city_kk: string | null }

/** Флаг, город и страна одной строкой. */
export function Place({ of, children }: { of: City; children?: ReactNode }) {
  const lang = useLang()
  const country = countryName(of.country_code, lang)
  const city = local({ city_ru: of.city_ru, city_kk: of.city_kk, city_en: of.city }, 'city', lang)
  return (
    <p className="place">
      <Flag code={of.country_code} />
      {city && city !== country ? `${city}, ${country}` : country}
      {children}
    </p>
  )
}
