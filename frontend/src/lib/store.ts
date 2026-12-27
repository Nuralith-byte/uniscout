import { useSyncExternalStore } from 'react'

/** Входа на сайт пока нет, поэтому всё личное лежит только в браузере посетителя. */
export interface Store<T> {
  get: () => T
  set: (next: T) => void
  subscribe: (onChange: () => void) => () => void
}

/** clean приводит прочитанное к нужному виду: в памяти браузера может лежать что угодно. */
export function createStore<T>(key: string, clean: (raw: unknown) => T): Store<T> {
  const read = () => {
    try {
      return clean(JSON.parse(localStorage.getItem(key) ?? 'null'))
    } catch {
      return clean(null)
    }
  }
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((listener) => listener())
  let value = read()

  // Сайт открыт в двух вкладках: изменение в одной сразу видно в другой
  globalThis.addEventListener?.('storage', (event) => {
    if (event.key !== key && event.key !== null) return
    value = read()
    emit()
  })

  return {
    get: () => value,
    set(next) {
      value = next
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // запись запрещена (приватный режим): помним, пока открыта вкладка
      }
      emit()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const useStore = <T>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.get, store.get)

export const idList = (raw: unknown): number[] =>
  Array.isArray(raw) ? raw.filter((id) => Number.isInteger(id) && id > 0) : []
