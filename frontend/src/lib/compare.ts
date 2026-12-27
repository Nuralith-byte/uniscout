import { createStore, idList } from './store'

export const COMPARE_MAX = 4 // больше четырёх столбцов рядом уже не прочитать

export const compare = createStore('uniscout.compare', (raw) => idList(raw).slice(0, COMPARE_MAX))

/** false — мест нет, вуз не добавлен. */
export function toggleCompare(id: number): boolean {
  const ids = compare.get()
  if (ids.includes(id)) compare.set(ids.filter((x) => x !== id))
  else if (ids.length < COMPARE_MAX) compare.set([...ids, id])
  else return false
  return true
}
