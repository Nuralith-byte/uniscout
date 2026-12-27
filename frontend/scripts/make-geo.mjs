// Готовит данные карты и названия стран: npm run geo
// Нужно запускать, только если меняешь этот файл: результат уже лежит в src/geo.
// Границы: Natural Earth (общественное достояние), названия стран: Unicode CLDR.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { feature } from 'topojson-client'

const require = createRequire(import.meta.url)
const { alpha2ToNumeric, getAlpha2Codes } = require('i18n-iso-countries')

// --- названия стран на трёх языках ---
const LANGS = ['ru', 'kk', 'en']
// В CLDR официальные имена, а люди ищут привычные
const COMMON = {
  KR: ['Южная Корея', 'Оңтүстік Корея', 'South Korea'],
  US: ['США', 'АҚШ', 'USA'],
  GB: ['Великобритания', 'Ұлыбритания', 'United Kingdom'],
  HK: ['Гонконг', 'Гонконг', 'Hong Kong'],
  MO: ['Макао', 'Макао', 'Macao'],
  AE: ['ОАЭ', 'БАӘ', 'UAE'],
  KG: ['Кыргызстан', 'Қырғызстан', 'Kyrgyzstan'],
}
const names = {}
const cldr = LANGS.map((lang) => new Intl.DisplayNames(lang, { type: 'region', style: 'short' }))
for (const code of Object.keys(getAlpha2Codes()).sort()) names[code] = COMMON[code] ?? cldr.map((n) => n.of(code))
writeFileSync('src/geo/countries.json', JSON.stringify(names).replaceAll('],', '],\n') + '\n')

// --- карта точками: в каждой клетке страна, которой она принадлежит ---
// Широта растянута в 1.3 раза, чтобы Казахстан и Европа не выглядели сплюснутыми
const GRID = { west: -170, north: 80, south: -56, step: 0.6, stretch: 1.3 }
const cols = 360 / GRID.step
const rows = Math.floor(((GRID.north - GRID.south) * GRID.stretch) / GRID.step)
const lonOf = (col) => ((GRID.west + (col + 0.5) * GRID.step + 180) % 360) - 180
const latOf = (row) => GRID.north - ((row + 0.5) * GRID.step) / GRID.stretch

const atlas = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'))
const byNumeric = Object.fromEntries(Object.keys(getAlpha2Codes()).map((code) => [alpha2ToNumeric(code), code]))
const countries = [''] // 0 — суша без страны в справочнике
const cells = new Uint8Array(cols * rows).fill(255) // 255 — вода
const inRing = (x, y, ring) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i]
    const [bx, by] = ring[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}
for (const { id, geometry } of feature(atlas, atlas.objects.countries).features) {
  const code = byNumeric[id] ?? ''
  if (code === 'AQ') continue
  let index = countries.indexOf(code)
  if (index < 0) index = countries.push(code) - 1
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  let found = 0
  let biggest = null
  for (const polygon of polygons) {
    const xs = polygon[0].map((p) => p[0])
    const ys = polygon[0].map((p) => p[1])
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    if (!biggest || (box[2] - box[0]) * (box[3] - box[1]) > (biggest[2] - biggest[0]) * (biggest[3] - biggest[1])) biggest = box
    for (let row = 0; row < rows; row++) {
      const lat = latOf(row)
      if (lat < box[1] || lat > box[3]) continue
      for (let col = 0; col < cols; col++) {
        const lon = lonOf(col)
        if (lon < box[0] || lon > box[2] || !inRing(lon, lat, polygon[0])) continue
        if (polygon.slice(1).some((hole) => inRing(lon, lat, hole))) continue
        cells[row * cols + col] = index
        found++
      }
    }
  }
  if (!found && code) {
    // Гонконг и Сингапур меньше клетки, но точка на карте им нужна
    const lon = (biggest[0] + biggest[2]) / 2
    const col = Math.floor((((lon - GRID.west) % 360) + 360) % 360 / GRID.step)
    const row = Math.floor(((GRID.north - (biggest[1] + biggest[3]) / 2) * GRID.stretch) / GRID.step)
    if (row >= 0 && row < rows) cells[row * cols + col] = index
  }
}

// Natural Earth рисует границы по факту, а здесь они как в документах ООН: Крым — Украина
for (let row = 0; row < rows; row++)
  for (let col = 0; col < cols; col++) {
    const [lon, lat] = [lonOf(col), latOf(row)]
    if (cells[row * cols + col] === countries.indexOf('RU') && lon > 32.4 && lon < 36.6 && lat > 44.3 && lat < 46)
      cells[row * cols + col] = countries.indexOf('UA')
  }

// Строка карты: [сколько клеток воды, сколько суши подряд, номер страны, снова вода, ...]
const lines = []
for (let row = 0; row < rows; row++) {
  const line = []
  let col = 0
  while (col < cols) {
    const start = col
    while (col < cols && cells[row * cols + col] === 255) col++
    if (col === cols) break
    const index = cells[row * cols + col]
    const from = col
    while (col < cols && cells[row * cols + col] === index) col++
    line.push(from - start, col - from, index)
  }
  lines.push(line)
}
writeFileSync('src/geo/world.json', JSON.stringify({ ...GRID, cols, countries, lines }))

const land = cells.reduce((n, c) => n + (c !== 255), 0)
console.log(`${cols}×${rows} клеток, суша ${land}, стран ${countries.length - 1}`)
const at = (lon, lat) => {
  const cell = cells[Math.floor(((GRID.north - lat) * GRID.stretch) / GRID.step) * cols + Math.floor((lon - GRID.west) / GRID.step)]
  return cell === 255 ? 'вода' : countries[cell] || 'без кода'
}
console.log('Астана', at(71.4, 51.1), '| Сеул', at(127, 37.5), '| Крым', at(34.2, 45.2), '| Приштина', at(21.1, 42.6), '| Токио', at(139.6, 35.8), '| Сидней', at(150.5, -33.7))
