import type { UniversityCard } from '../api/client'
import names from '../geo/countries.json'

const COUNTRIES: Record<string, string[]> = names

/** Подходит ли вуз под набранный текст: каждое слово ищем в названиях, городе и стране на всех языках. */
export function matches(uni: UniversityCard, q: string): boolean {
  const text = [
    uni.name_en, uni.name_ru, uni.name_kk, uni.short_name, uni.city, uni.city_ru, uni.city_kk,
    ...(COUNTRIES[uni.country_code] ?? []),
  ].join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).every((word) => text.includes(word))
}
