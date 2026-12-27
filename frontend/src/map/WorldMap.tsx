import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { UniversityCard } from '../api/client'
import Cover from '../components/Cover'
import { local, useLang, useT } from '../i18n'
import { countryName } from '../lib/countries'
import { aloneFrom, countryAt, grouped, HOME, project, WORLD, type Group, type Point } from '../lib/geo'
import { GAP, shownTags } from '../lib/tags'
import { useTheme } from '../lib/theme'
import { fit, opening, toScreen, toWorld, type Pad, type View } from '../lib/view'
import { MapEngine, MAX } from './engine'
import { createLand, type Look } from './land'
import { paintArcs, readPalette, type Arcs, type Palette } from './paint'

interface Pin extends Point {
  uni: UniversityCard
}
export interface MapHandle {
  show: (unis: UniversityCard[]) => void
  whole: () => void
  zoom: (factor: number) => void
}
interface Props {
  unis: UniversityCard[]
  picked: UniversityCard | undefined
  /** Что занято шапкой и карточкой: метки под них прятать нельзя. */
  pad: () => Pad
  onPick: (unis: UniversityCard[], event: { detail: number }) => void
  onCountry: (code: string) => void
  onEmpty: () => void
  onMove: () => void
}

const START = project(HOME)
const EDGES = [{ x: 0, y: 0 }, { x: WORLD.w, y: WORLD.h }]
const NO_PAD = { top: 0, right: 0, bottom: 0, left: 0 }
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const toPins = (unis: UniversityCard[]): Pin[] =>
  unis.flatMap((uni) => (uni.lat === null || uni.lon === null ? [] : [{ ...project({ lat: uni.lat, lon: uni.lon }), uni }]))
const keyOf = ({ items }: Group<Pin>) => `${items.length > 1 ? 'g' : 'u'}${items[0].uni.id}`
const has = (group: Group<Pin>, uni: UniversityCard | undefined) => group.items.some((pin) => pin.uni.id === uni?.id)

export default forwardRef<MapHandle, Props>(function WorldMap({ unis, picked, pad, onPick, onCountry, onEmpty, onMove }, handle) {
  const t = useT()
  const lang = useLang()
  const theme = useTheme()
  const root = useRef<HTMLDivElement>(null)
  const landCanvas = useRef<HTMLCanvasElement>(null)
  const arcsCanvas = useRef<HTMLCanvasElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const engine = useRef<MapEngine>()
  const opened = useRef(false)
  const palette = useRef<Palette>()
  const elements = useRef(new Map<string, HTMLElement>())
  const widths = useRef(new Map<string, number>())
  const pins = useMemo(() => toPins(unis), [unis])
  const [groups, setGroups] = useState<Group<Pin>[]>([])
  const [country, setCountry] = useState('')
  const scene = useRef<Arcs & Omit<Look, 'colors'>>({ ends: [], target: null, withUnis: new Set(), hovered: '', calm: calm.matches })

  // То, что нужно кадру. React об этом не знает: иначе он перерисовывал бы всё 60 раз в секунду
  const live = useRef({ pins, picked, groups, onMove, onHover: setCountry, k: 0 })
  Object.assign(live.current, { pins, picked, onMove })

  /** Метки собираются в скопления и расходятся, когда меняется масштаб. */
  const regroup = (k: number) => {
    const next = grouped(live.current.pins, GAP / k)
    const same = (list: Group<Pin>[]) => list.map((group) => group.items.map((pin) => pin.uni.id).join('+')).join()
    if (same(next) === same(live.current.groups)) return
    live.current.groups = next
    scene.current.ends = next
    setGroups(next)
  }

  const place = (view: View) => {
    const at = live.current.groups.map((group) => toScreen(view, group))
    live.current.groups.forEach((group, i) => {
      const element = elements.current.get(keyOf(group))
      if (element) element.style.transform = `translate3d(${at[i].x}px, ${at[i].y}px, 0)`
    })
    if (view.k === live.current.k) return
    live.current.k = view.k
    // Подписи: сначала выбранный вуз, потом вузы с полным грантом
    const weight = (group: Group<Pin>) => (has(group, live.current.picked) ? 2 : group.items[0].uni.grant_level === 'full' ? 1 : 0)
    const order = live.current.groups.map((_, i) => i).sort((a, b) => weight(live.current.groups[b]) - weight(live.current.groups[a]))
    const shown = shownTags(order.map((i) => ({ ...at[i], width: widths.current.get(keyOf(live.current.groups[i])) ?? 0 })))
    order.forEach((i, n) => elements.current.get(keyOf(live.current.groups[i]))?.toggleAttribute('data-tag', shown[n]))
  }

  useLayoutEffect(() => {
    const box = root.current!
    const surfaces = [landCanvas.current!, arcsCanvas.current!]
    const land = createLand(surfaces[0], () => map.wake())
    const ctx = surfaces[1].getContext('2d')!
    palette.current = readPalette(box)
    const map = new MapEngine(box, {
      draw(view, size, now) {
        if (!palette.current || !size.w) return false
        regroup(view.k)
        place(view)
        land.draw(view, size, { ...scene.current, colors: palette.current })
        return paintArcs(ctx, view, size, palette.current, scene.current, now)
      },
      hover(at) {
        const code = at ? countryAt(toWorld(map.view, at)) : ''
        const known = scene.current.withUnis.has(code) ? code : ''
        if (at && tip.current) {
          tip.current.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`
          tip.current.toggleAttribute('data-left', at.x > map.size.w - 220) // у правого края подсказка слева от курсора
        }
        if (known === scene.current.hovered) return
        scene.current.hovered = known
        live.current.onHover(known)
        map.wake()
      },
      moved: () => live.current.onMove(),
    })
    engine.current = map
    const measure = () => {
      const size = { w: box.clientWidth, h: box.clientHeight }
      if (size.w === map.size.w && size.h === map.size.h) return
      const sharp = Math.min(devicePixelRatio, 2) // на экранах 3× разницы не видно, а рисовать вдвое дольше
      for (const surface of surfaces) {
        surface.width = Math.round(size.w * sharp)
        surface.height = Math.round(size.h * sharp)
      }
      ctx.setTransform(sharp, 0, 0, sharp, 0, 0)
      if (!map.size.w) map.view = opening([], START, size, NO_PAD)
      map.resize(size)
    }
    measure() // сразу: вузы могут быть уже загружены, и карте нужен размер, чтобы показать их все
    const watcher = new ResizeObserver(measure)
    watcher.observe(box)
    return () => {
      watcher.disconnect()
      map.destroy()
      land.destroy()
      opened.current = false
      live.current.groups = []
    }
    // Карта создаётся один раз, свежие данные она берёт из live и scene
  }, [])

  useLayoutEffect(() => {
    const map = engine.current!
    scene.current.withUnis = new Set(unis.map((uni) => uni.country_code))
    if (!opened.current && pins.length && map.size.w) {
      opened.current = true
      const chosen = toPins(picked ? [picked] : [])
      map.go(chosen.length ? fit(chosen, map.size, pad(), 6) : opening(pins, START, map.size, pad()), true)
    }
    regroup(map.view.k)
    map.wake()
  }, [pins])

  useLayoutEffect(() => {
    live.current.k = 0 // подписи пересчитать: метки другие или выбран другой вуз
    place(engine.current!.view)
  }, [groups, picked, lang])

  useLayoutEffect(() => {
    const map = engine.current!
    const target = pins.find((pin) => pin.uni.id === picked?.id)
    scene.current.target = target ? { to: target, since: performance.now() } : null
    scene.current.calm = calm.matches
    if (target && opened.current) map.reveal(target, pad(), aloneFrom(pins, target, GAP, map.goal.k, MAX))
    map.wake()
  }, [picked?.id])

  useLayoutEffect(() => {
    palette.current = readPalette(root.current!)
    engine.current!.wake()
  }, [theme])

  /** Самый спокойный масштаб, при котором метки расходятся. Стоят вплотную — покажем их списком. */
  const open = (items: Pin[], event: { detail: number }) => {
    const map = engine.current!
    for (const max of [6, 12, MAX]) {
      const target = fit(items, map.size, pad(), max)
      const apart = grouped(items, GAP / target.k).length
      if (apart === items.length || (max === MAX && apart > 1)) return map.go(target)
    }
    onPick(items.map((pin) => pin.uni), event)
  }

  useImperativeHandle(handle, () => ({
    show: (some) => engine.current!.go(fit(toPins(some), engine.current!.size, pad(), 7)),
    whole: () => engine.current!.go(fit(EDGES, engine.current!.size, NO_PAD, MAX)),
    zoom: (factor) => engine.current!.zoom(factor),
  }))

  const onKey = (event: KeyboardEvent) => {
    const map = engine.current!
    const step = 90
    const keys: Record<string, () => void> = {
      ArrowLeft: () => map.pan(step, 0),
      ArrowRight: () => map.pan(-step, 0),
      ArrowUp: () => map.pan(0, step),
      ArrowDown: () => map.pan(0, -step),
      '+': () => map.zoom(1.6),
      '=': () => map.zoom(1.6),
      '-': () => map.zoom(1 / 1.6),
    }
    if (!keys[event.key] || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    keys[event.key]()
  }

  const inCountry = country && unis.filter((uni) => uni.country_code === country).length
  return (
    <div
      ref={root}
      className="world"
      role="region"
      aria-label={t.map.label}
      tabIndex={0}
      onKeyDown={onKey}
      onClick={(event) => {
        if (event.detail > 1) return // двойной щелчок приближает карту, об этом знает engine
        if (event.target instanceof Element && event.target.closest('.pin')) return
        const box = event.currentTarget.getBoundingClientRect()
        const code = countryAt(toWorld(engine.current!.view, { x: event.clientX - box.left, y: event.clientY - box.top }))
        if (scene.current.withUnis.has(code)) onCountry(code)
        else onEmpty()
      }}
    >
      <canvas ref={landCanvas} aria-hidden="true" />
      <canvas ref={arcsCanvas} aria-hidden="true" />
      {groups.map((group) => {
        const key = keyOf(group)
        const [{ uni }] = group.items
        const many = group.items.length > 1
        const name = local(uni, 'name', lang)
        return (
          <button
            key={key}
            ref={(element) => {
              if (element) elements.current.set(key, element)
              else elements.current.delete(key)
            }}
            type="button"
            className={`pin ${many ? 'many' : (uni.grant_level ?? '')}`}
            aria-pressed={many ? undefined : uni.id === picked?.id}
            data-on={has(group, picked) || undefined}
            aria-label={many ? t.map.cluster(group.items.length) : `${name}, ${countryName(uni.country_code, lang)}`}
            title={many ? undefined : name}
            onClick={(event) => (many ? open(group.items, event) : onPick([uni], event))}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) engine.current!.reveal(group, pad())
            }}
          >
            <span className="face">{many ? group.items.length : <Cover of={uni} thumb eager />}</span>
            {!many && (
              <span
                className="tag"
                ref={(element) => {
                  if (element) widths.current.set(key, element.offsetWidth)
                }}
              >
                {uni.short_name ?? name}
              </span>
            )}
          </button>
        )
      })}
      <div ref={tip} className="map-tip" data-on={!!country || undefined} aria-hidden="true">
        {country && `${countryName(country, lang)}: ${t.map.unisIn(inCountry || 0)}`}
      </div>
    </div>
  )
})
