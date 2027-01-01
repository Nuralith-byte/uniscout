import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { UniversityCard } from '../api/client'
import { local, useLang } from '../i18n'
import { HOME, project, type Point } from '../lib/geo'
import { bend, onRoute } from '../lib/route'
import { useTheme } from '../lib/theme'
import { fit, toScreen, type Size } from '../lib/view'
import { createLand, type Land } from '../map/land'
import { readPalette } from '../map/paint'
import Cover from './Cover'

const START = project(HOME)
const NARROW = 760

type Placed = UniversityCard & { lat: number; lon: number }
export const isPlaced = (uni: UniversityCard | undefined): uni is Placed => !!uni && uni.lat !== null && uni.lon !== null

interface Props {
  unis: Placed[]
  main: Placed
  part: number // какая доля пути к главному вузу уже пройдена
  picked: number | null // вуз, на строку которого навели
  home: string
  label: string
}

const curve = (from: Point, top: Point, to: Point) => `M${from.x} ${from.y}Q${top.x} ${top.y} ${to.x} ${to.y}`

/** Заявка как маршрут: сплошная линия уже пройдена, пунктир впереди. Это картинка: те же вузы ссылками стоят в списке сроков. */
export default function RouteMap({ unis, main, part, picked, home, label }: Props) {
  const lang = useLang()
  const theme = useTheme()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const land = useRef<Land>()
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  const [ready, setReady] = useState(0) // видеокарта вернула холст: нарисовать заново

  useLayoutEffect(() => {
    const node = box.current!
    const measure = () => setSize({ w: node.clientWidth, h: node.clientHeight })
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(node)
    land.current = createLand(canvas.current!, () => setReady((times) => times + 1))
    return () => {
      watcher.disconnect()
      land.current?.destroy()
    }
  }, [])

  const narrow = size.w < NARROW
  const ids = unis.map((uni) => uni.id).join()
  const view = useMemo(() => {
    // На телефоне показываем один маршрут: восемь на такой ширине слипаются
    const ends = (narrow ? [main] : unis).map(project)
    const pad = narrow ? { top: 62, right: 46, bottom: 40, left: 46 } : { top: 96, right: 70, bottom: 130, left: 470 }
    return fit([START, ...ends], size, pad, narrow ? 2.4 : 6)
    // Список вузов приходит новым на каждый показ страницы, а карту перерисовываем, только когда он правда другой
  }, [ids, main.id, size, narrow])

  useLayoutEffect(() => {
    if (!size.w || !land.current) return
    const sharp = Math.min(devicePixelRatio, 2)
    canvas.current!.width = Math.round(size.w * sharp)
    canvas.current!.height = Math.round(size.h * sharp)
    land.current.draw(view, size, { colors: readPalette(box.current!), withUnis: new Set(unis.map((uni) => uni.country_code)), hovered: '' })
  }, [view, size, theme, ready])

  const from = toScreen(view, START)
  const shown = unis.find((uni) => uni.id === picked) ?? main
  const done = shown.id === main.id ? part : 0
  const to = toScreen(view, project(shown))
  const at = onRoute(from, to, done)
  const top = bend(from, to)
  const half = { x: from.x + (top.x - from.x) * done, y: from.y + (top.y - from.y) * done } // кусок той же кривой до точки at

  return (
    <div className="route-map" ref={box} role="img" aria-label={label}>
      <canvas ref={canvas} />
      {size.w > 0 && (
        <>
          <svg width={size.w} height={size.h}>
            {!narrow &&
              unis
                .filter((uni) => uni.id !== shown.id)
                .map((uni) => {
                  const end = toScreen(view, project(uni))
                  return (
                    <g key={uni.id} className="other">
                      <path d={curve(from, bend(from, end), end)} />
                      <circle cx={end.x} cy={end.y} r="4.5" />
                    </g>
                  )
                })}
            <path className="ahead" d={curve(from, top, to)} />
            {done > 0 && <path key={shown.id} className="behind" d={curve(from, half, at)} pathLength={1} />}
          </svg>
          <span className="stop-home" style={{ translate: `${from.x}px ${from.y}px` }}>
            <b>{home}</b>
          </span>
          {done > 0 && done < 1 && <span className="you" style={{ translate: `${at.x}px ${at.y}px` }} />}
          <span className="stop-end" key={shown.id} style={{ translate: `${to.x}px ${to.y}px` }}>
            <Cover of={shown} thumb eager />
            <b>{shown.short_name ?? local(shown, 'name', lang)}</b>
          </span>
        </>
      )}
    </div>
  )
}
