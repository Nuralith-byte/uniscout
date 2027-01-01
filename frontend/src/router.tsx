import type { ComponentType } from 'react'
import { createBrowserRouter, useRouteError } from 'react-router'
import Layout from './components/Layout'
import Page from './components/Page'
import { Broken, Loading, NotFound, RowSkeletons } from './components/states'
import Catalog from './pages/Catalog'

/** Страница загружается, когда её открыли: каталог появляется быстрее даже на слабом интернете. */
const page = (load: () => Promise<{ default: ComponentType }>) => ({
  lazy: async () => ({ Component: (await load()).default }),
  hydrateFallbackElement: (
    <Page>
      <Loading>
        <RowSkeletons count={4} />
      </Loading>
    </Page>
  ),
})

/** Страница сломалась или не скачалась: меню остаётся, можно попробовать ещё раз. */
function Crash() {
  console.error(useRouteError())
  return <Broken onRetry={() => location.reload()} />
}

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {
        errorElement: <Crash />,
        children: [
          { index: true, element: <Catalog /> },
          { path: 'u/:slug', ...page(() => import('./pages/University')) },
          { path: 'grants', ...page(() => import('./pages/Grants')) },
          { path: 'grants/:slug', ...page(() => import('./pages/Grant')) },
          { path: 'map', ...page(() => import('./pages/Map')) },
          { path: 'compare', ...page(() => import('./pages/Compare')) },
          { path: 'agent', ...page(() => import('./pages/Agent')) },
          { path: 'agent/form', ...page(() => import('./pages/Form')) },
          { path: 'agent/:kind/:slug', ...page(() => import('./pages/Prepare')) },
          { path: 'letters', ...page(() => import('./pages/Letters')) },
          { path: 'letters/:tab', ...page(() => import('./pages/Letters')) },
          { path: 'favorites', ...page(() => import('./pages/Favorites')) },
          { path: 'applications', ...page(() => import('./pages/Applications')) },
          { path: 'deadlines', ...page(() => import('./pages/Deadlines')) },
          { path: 'profile', ...page(() => import('./pages/Profile')) },
          { path: 'photos', ...page(() => import('./pages/Photos')) },
          { path: 'more', ...page(() => import('./pages/More')) },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
])
