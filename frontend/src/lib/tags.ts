// С крупным шрифтом в браузере метки и подписи больше, и места им нужно больше
const scale = parseFloat(globalThis.document ? getComputedStyle(document.documentElement).fontSize : '') / 16 || 1

/** Диаметр метки на карте и расстояние, ближе которого метки собираются в одну. */
export const PIN = 40 * scale
export const GAP = 46 * scale

interface Labelled {
  x: number
  y: number
  width: number // ширина подписи
}
type Box = [left: number, top: number, right: number, bottom: number]

const overlap = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

/** У каких меток видна подпись. Метки идут от важной к менее важной, подпись стоит под меткой. */
export function shownTags(pins: Labelled[]): boolean[] {
  const faces = pins.map(({ x, y }): Box => [x - PIN / 2, y - PIN / 2, x + PIN / 2, y + PIN / 2])
  const taken: Box[] = []
  return pins.map(({ x, y, width }, i) => {
    const tag: Box = [x - width / 2 - 3, y + PIN / 2 + 2, x + width / 2 + 3, y + PIN / 2 + 22 * scale]
    const free = !taken.some((other) => overlap(tag, other)) && !faces.some((face, j) => j !== i && overlap(tag, face))
    if (free) taken.push(tag)
    return free
  })
}
