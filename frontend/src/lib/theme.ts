import { createStore, useStore } from './store'

type Theme = 'light' | 'dark'

// null — человек ничего не выбирал, тогда сайт следует за настройкой телефона или компьютера.
// До первой отрисовки ту же тему ставит public/theme.js, иначе страница мигала бы белым.
const chosen = createStore('uniscout.theme', (raw): Theme | null => (raw === 'light' || raw === 'dark' ? raw : null))
const system = globalThis.matchMedia?.('(prefers-color-scheme: dark)')

const current = (): Theme => chosen.get() ?? (system?.matches ? 'dark' : 'light')

const theme = {
  get: current,
  set: chosen.set,
  subscribe(listener: () => void) {
    const stop = chosen.subscribe(listener)
    system?.addEventListener('change', listener)
    return () => {
      stop()
      system?.removeEventListener('change', listener)
    }
  },
}

function apply() {
  const root = document.documentElement
  root.dataset.theme = current()
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--shell'))
}

export function followTheme(): void {
  theme.subscribe(apply)
}

export const useTheme = () => useStore(theme)
export const toggleTheme = () => theme.set(current() === 'dark' ? 'light' : 'dark')
