import { landDots } from '../lib/geo'
import type { Size, View } from '../lib/view'

/** Из чего бывает точка: обычная суша, страна с вузами, страна под мышкой, Казахстан. */
export const KINDS = ['land', 'busy', 'hover', 'home'] as const

export interface Look {
  colors: Record<(typeof KINDS)[number], string>
  withUnis: Set<string>
  hovered: string
}
export interface Land {
  draw: (view: View, size: Size, look: Look) => void
  destroy: () => void
}

const LEVELS = landDots()
const DOTS = LEVELS.flatMap((dots, level) => dots.map((dot) => ({ ...dot, level })))

const ramp = (n: number, from: number, to: number) => Math.min(Math.max((n - from) / (to - from), 0), 1)

/** Радиусы точек трёх уровней. Новые вырастают между прежними, поэтому рисунок не перескакивает. */
export function radii(k: number): [number, number, number] {
  const second = ramp(k, 2.6, 3.4)
  const third = ramp(k, 5.2, 6.8)
  const r = Math.min(k * (4 - 2 * second - third) * 0.34, 4.6)
  return [r, r * second, r * third]
}

const kindOf = (country: string, { withUnis, hovered }: Look) =>
  country === 'KZ' ? 3 : !withUnis.has(country) ? 0 : country === hovered ? 2 : 1

/** Рисует сушу точками. Точек 55 тысяч: видеокарта успевает за кадр, а обычный холст нет. */
export function createLand(canvas: HTMLCanvasElement, redraw: () => void): Land {
  return onGpu(canvas, redraw) ?? onCanvas(canvas)
}

const VERTEX = `
attribute vec3 place; // место на карте и уровень
attribute float kind;
uniform vec3 view; // масштаб и сдвиг
uniform vec2 size;
uniform vec3 radius;
varying float r;
varying float k;
void main() {
  r = place.z < 0.5 ? radius.x : place.z < 1.5 ? radius.y : radius.z;
  k = kind;
  vec2 at = (view.yz + view.x * place.xy) / size * 2.0 - 1.0;
  gl_Position = r > 0.0 ? vec4(at.x, -at.y, 0.0, 1.0) : vec4(2.0, 2.0, 0.0, 1.0);
  gl_PointSize = 2.0 * r + 2.0;
}`
const FRAGMENT = `
precision mediump float;
uniform vec3 colors[4];
varying float r;
varying float k;
void main() {
  float edge = r + 0.5 - length(gl_PointCoord - 0.5) * (2.0 * r + 2.0);
  if (edge <= 0.0) discard;
  vec3 color = k < 0.5 ? colors[0] : k < 1.5 ? colors[1] : k < 2.5 ? colors[2] : colors[3];
  gl_FragColor = vec4(color, 1.0) * min(edge, 1.0);
}`

function onGpu(canvas: HTMLCanvasElement, redraw: () => void): Land | null {
  const context = canvas.getContext('webgl', { antialias: false })
  if (!context) return null
  const gl = context
  let program: WebGLProgram
  let kinds: WebGLBuffer | null
  let painted: Look | null = null // для какого вида уже посчитаны цвета точек

  function setup() {
    program = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    const attribute = (name: string, count: number, type: number) => {
      const place = gl.getAttribLocation(program, name)
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(place)
      gl.vertexAttribPointer(place, count, type, false, 0, 0)
      return buffer
    }
    attribute('place', 3, gl.FLOAT)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(DOTS.flatMap(({ x, y, level }) => [x, y, level])), gl.STATIC_DRAW)
    kinds = attribute('kind', 1, gl.UNSIGNED_BYTE)
    painted = null
  }
  // Телефон может отобрать видеокарту у свёрнутой вкладки. Вернёт — рисуем заново
  const lost = (event: Event) => event.preventDefault()
  const restored = () => {
    setup()
    redraw()
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  setup()

  return {
    draw(view, size, look) {
      const sharp = canvas.width / size.w
      const uniform = (name: string) => gl.getUniformLocation(program, name)
      if (painted?.withUnis !== look.withUnis || painted.hovered !== look.hovered) {
        gl.bindBuffer(gl.ARRAY_BUFFER, kinds)
        gl.bufferData(gl.ARRAY_BUFFER, Uint8Array.from(DOTS, ({ country }) => kindOf(country, look)), gl.DYNAMIC_DRAW)
        painted = { ...look }
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform3f(uniform('view'), view.k * sharp, view.x * sharp, view.y * sharp)
      gl.uniform2f(uniform('size'), canvas.width, canvas.height)
      gl.uniform3fv(uniform('radius'), radii(view.k).map((r) => r * sharp))
      gl.uniform3fv(uniform('colors'), KINDS.flatMap((kind) => rgb(look.colors[kind])))
      gl.drawArrays(gl.POINTS, 0, DOTS.length)
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      gl.deleteProgram(program)
    },
  }
}

/** #dcd9d3 → доли красного, зелёного и синего */
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.trim().slice(i, i + 2), 16) / 255)

/** Запасной вариант для устройств без WebGL: квадратики вместо кружков, зато быстро. */
function onCanvas(canvas: HTMLCanvasElement): Land {
  const ctx = canvas.getContext('2d')
  return {
    draw(view, size, look) {
      if (!ctx) return
      const sharp = canvas.width / size.w
      const sizes = radii(view.k).map((r) => r * 1.7)
      ctx.setTransform(sharp, 0, 0, sharp, 0, 0)
      ctx.clearRect(0, 0, size.w, size.h)
      let now = ''
      for (const { x, y, level, country } of DOTS) {
        const side = sizes[level]
        const [left, top] = [view.x + view.k * x - side / 2, view.y + view.k * y - side / 2]
        if (side < 0.4 || left < -side || top < -side || left > size.w || top > size.h) continue
        const color = look.colors[KINDS[kindOf(country, look)]]
        if (color !== now) ctx.fillStyle = now = color
        ctx.fillRect(left, top, side, side)
      }
    },
    destroy() {},
  }
}
