import { useQuery } from '@tanstack/react-query'
import { applications } from '../lib/applications'
import { useStore } from '../lib/store'
import { api } from './client'

const LONG = 10 * 60_000 // каталог и гранты меняются редко, лишний раз сервер не дёргаем

export const useAllUnis = (enabled = true) =>
  useQuery({ queryKey: ['all-universities'], queryFn: api.all, staleTime: LONG, enabled })
export const useGrants = (enabled = true) =>
  useQuery({ queryKey: ['grants'], queryFn: api.grants, staleTime: LONG, enabled })
export const uniQuery = (slug: string) => ({ queryKey: ['university', slug], queryFn: () => api.detail(slug), staleTime: LONG })
export const grantQuery = (slug: string) => ({ queryKey: ['grant', slug], queryFn: () => api.grant(slug), staleTime: LONG })

/** Заявки вместе с вузом или грантом, куда они. always — грузить каталог, даже если заявок ещё нет. */
export function useCases(always = false) {
  const apps = useStore(applications)
  const unis = useAllUnis(always || apps.length > 0)
  const grants = useGrants(always || apps.length > 0)
  return {
    apps,
    unis: unis.data,
    grants: grants.data,
    cases: apps
      .map((app) => ({
        app,
        uni: app.kind === 'uni' ? unis.data?.find((uni) => uni.id === app.ref) : undefined,
        grant: app.kind === 'grant' ? grants.data?.find((grant) => grant.slug === app.ref) : undefined,
      }))
      .filter(({ uni, grant }) => uni || grant),
    failed: (unis.isError && !unis.data) || (grants.isError && !grants.data),
    retry: () => {
      unis.refetch()
      grants.refetch()
    },
  }
}
