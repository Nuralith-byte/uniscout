// После подключения Supabase Auth (недели 5-6) содержимое мёрджится в БД
// одним вызовом POST /me/favorites/merge.
import { createStore, idList } from './store'

export const favorites = createStore('uniscout.favorites', idList)

export function toggleFavorite(id: number): void {
  const ids = favorites.get()
  favorites.set(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
}
