import { expect, test } from 'vitest'
import type { UniversityCard } from '../api/client'
import { matches } from './search'

const kaist = {
  name_en: 'KAIST', name_ru: 'Корейский институт передовых технологий', name_kk: null, short_name: 'KAIST',
  city: 'Daejeon', city_ru: 'Тэджон', city_kk: 'Тэджон', country_code: 'KR',
} as UniversityCard

test('вуз находится по любому языку, городу и стране', () => {
  for (const q of ['', ' ', 'kaist', 'КОРЕЙСКИЙ', 'тэджон', 'daejeon', 'корея', 'Korea', 'институт тэджон'])
    expect(matches(kaist, q), q).toBe(true)
  for (const q of ['mit', 'сеул', 'институт сеул']) expect(matches(kaist, q), q).toBe(false)
})
