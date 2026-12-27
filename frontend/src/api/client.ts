// Тонкий API-клиент. В проде задай VITE_API_URL (URL Render-сервиса), локально работает Vite-proxy.
// Косую черту в конце убираем: адрес часто копируют из браузера вместе с ней
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '') + '/api/v1'

export interface Photo {
  url: string
  author: string
  license: string
  license_url: string | null
  source_url: string
}

export type GrantLevel = 'full' | 'tuition' | 'partial'

interface UniversityBase {
  id: number
  slug: string
  name_en: string
  name_ru: string | null
  name_kk: string | null
  short_name: string | null
  country_code: string
  city: string | null
  city_ru: string | null
  city_kk: string | null
  lat: number | null
  lon: number | null
  timezone: string | null
  photo: Photo | null
  data_source: string
  last_verified_at: string | null
}

export interface UniversityCard extends UniversityBase {
  tuition_usd: number | null
  tuition_from: boolean // цена зависит от программы, показана самая низкая
  application_fee_usd: number | null
  sat_min: number | null
  sat_p25: number | null
  sat_p75: number | null
  sat_required: string | null
  ielts_min: number | null
  toefl_ibt_min: number | null
  gpa_min: number | null
  application_system: string | null // common_app | ucas | direct
  grant_level: GrantLevel | null
  grants_count: number
  next_deadline: string | null
  requirements_unknown: boolean
}

export interface SearchResponse {
  items: UniversityCard[]
  total: number
  page: number
  per_page: number
}

export interface Requirement {
  degree_level: string
  sat_min: number | null
  sat_p25: number | null
  sat_p75: number | null
  sat_required: string | null
  ielts_min: number | null
  toefl_ibt_min: number | null
  gpa_min: number | null
  extracurriculars_weight: string | null
  notes_ru: string | null
  notes_kk: string | null
  notes_en: string | null
  source_url: string | null
  last_verified_at: string | null
}

export interface Cost {
  degree_level: string
  cost_type: 'tuition_year' | 'application_fee' | 'living_estimate_year'
  amount: number
  amount_max: number | null
  currency: string
  amount_usd: number | null
  source_url: string | null
  last_verified_at: string | null
}

export interface Deadline {
  degree_level: string
  round_name: string
  deadline_date: string
  intake_term: string | null
  source_url: string | null
  last_verified_at: string | null
}

type Sum = { amount: number; amount_max?: number; currency: string; period: string }

export interface Grant {
  id: number
  slug: string
  kind: 'grant' | 'discount' | 'opportunity'
  level: GrantLevel | null
  provider: string
  country_code: string | null
  degree_levels: string[] | null
  coverage: {
    tuition?: 'full' | 'partial'
    stipend?: true | Sum
    housing?: true | 'if_available'
    flight?: true
    insurance?: true
    visa?: true
    books?: true
    language_year?: true
  } | null
  title_ru: string
  title_kk: string
  title_en: string
  summary_ru: string
  summary_kk: string
  summary_en: string
  opens_on: string | null
  closes_on: string | null
  dates_status: 'confirmed' | 'estimated' | 'with_admission' | 'always' | 'unknown'
  is_official_source: boolean
  last_verified_at: string | null
}

type Texts<F extends string> = { [K in `${F}_${'ru' | 'kk' | 'en'}`]: string | null }

export interface GrantDetail extends Grant, Texts<'who'>, Texts<'how'>, Texts<'note'> {
  apply_url: string | null
  source_url: string | null
  extra_sources: string[] | null
  universities: Pick<UniversityBase, 'id' | 'slug' | 'name_en' | 'name_ru' | 'name_kk' | 'country_code' | 'photo'>[]
}

export interface UniversityDetail extends UniversityBase, Texts<'description'> {
  website_url: string | null
  apply_url: string | null
  application_system: string | null
  rankings: Record<string, number> | null
  source_url: string | null
  requirements: Requirement[]
  costs: Cost[]
  deadlines: Deadline[]
  scholarships: Grant[]
  country_scholarships: Grant[]
}

export interface FilterMeta {
  countries: string[]
}

export interface SearchParams {
  q?: string
  country?: string
  sat?: number
  ielts?: number
  max_tuition_usd?: number
  or_full_grant?: boolean
  grant?: GrantLevel | 'any'
  deadline_before?: string
  sort?: string
  page?: number
  per_page?: number
}

export class ApiError extends Error {
  constructor(readonly status: number, body: string) {
    super(`API ${status}: ${body}`)
  }
}

async function get<T>(path: string, params?: object): Promise<T> {
  const url = new URL(BASE + path, window.location.origin)
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }
  const res = await fetch(url)
  if (!res.ok) throw new ApiError(res.status, await res.text())
  return res.json()
}

const PAGE = 100 // больше за один запрос API не отдаёт

export const api = {
  search: (params: SearchParams) => get<SearchResponse>('/universities', params),
  /** Все вузы: для карты, сравнения, избранного и подсчётов. */
  all: async (): Promise<UniversityCard[]> => {
    const first = await api.search({ per_page: PAGE })
    const rest = Array.from({ length: Math.ceil(first.total / PAGE) - 1 }, (_, i) => api.search({ per_page: PAGE, page: i + 2 }))
    return [first, ...(await Promise.all(rest))].flatMap((page) => page.items)
  },
  detail: (slug: string) => get<UniversityDetail>(`/universities/${encodeURIComponent(slug)}`),
  filters: () => get<FilterMeta>('/meta/filters'),
  grants: () => get<Grant[]>('/scholarships'),
  grant: (slug: string) => get<GrantDetail>(`/scholarships/${encodeURIComponent(slug)}`),
  /** Клик по ссылке на подачу. Для гранта вуз не указываем. */
  outboundClick: (target_url: string, university_id?: number) => {
    // fire-and-forget beacon — не блокируем переход
    const body = JSON.stringify({ university_id, target_url })
    const url = BASE + '/events/outbound-click'
    if (navigator.sendBeacon?.(url, new Blob([body], { type: 'application/json' }))) return
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
  },
}
