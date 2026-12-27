import { isoDate } from './format'
import { createStore } from './store'

export const STATUSES = ['preparing', 'sent', 'accepted', 'rejected'] as const
export type Status = (typeof STATUSES)[number]

/** Куда подаёмся: в вуз (его id) или на грант (его slug). */
export type Target = { kind: 'uni'; ref: number } | { kind: 'grant'; ref: string }

/** Документ из готового списка называется по id на языке сайта, свой — как его назвал человек. */
export interface Doc {
  id: string
  name?: string
  done: boolean
}

/** ticks — условия гранта, которые человек отметил у агента (текст условия на русском). */
export type Application = Target & { status: Status; sentOn: string | null; docs: Doc[]; ticks: string[] }

export const DEFAULT_DOCS = ['passport', 'transcript', 'english', 'essay', 'references'] as const

const isDoc = (raw: unknown): raw is Doc => {
  const doc = raw as Doc | null
  return typeof doc?.id === 'string' && typeof doc.done === 'boolean' && ['string', 'undefined'].includes(typeof doc.name)
}

const isApplication = (raw: unknown): raw is Application => {
  const app = raw as Application | null
  return (
    ((app?.kind === 'uni' && Number.isInteger(app.ref)) || (app?.kind === 'grant' && typeof app.ref === 'string')) &&
    STATUSES.includes(app.status)
  )
}

export const applications = createStore('uniscout.applications', (raw): Application[] =>
  (Array.isArray(raw) ? raw : []).filter(isApplication).map((app) => ({
    ...app,
    sentOn: /^\d{4}-\d\d-\d\d$/.test(app.sentOn ?? '') ? app.sentOn : null,
    docs: (Array.isArray(app.docs) ? app.docs : []).filter(isDoc),
    ticks: (Array.isArray(app.ticks) ? app.ticks : []).filter((tick) => typeof tick === 'string'),
  })),
)

export const isSame = (a: Target, b: Target) => a.kind === b.kind && a.ref === b.ref

export function addApplication(target: Target): void {
  const all = applications.get()
  if (all.some((app) => isSame(app, target))) return
  const docs = DEFAULT_DOCS.map((id) => ({ id, done: false }))
  applications.set([...all, { ...target, status: 'preparing', sentOn: null, docs, ticks: [] }])
}

export function updateApplication(target: Target, change: { status?: Status; docs?: Doc[]; ticks?: string[] }): void {
  applications.set(
    applications.get().map((app) => {
      if (!isSame(app, target)) return app
      const next = { ...app, ...change }
      if (next.status === 'preparing') next.sentOn = null
      else next.sentOn ??= isoDate(new Date())
      return next
    }),
  )
}

/** Отмечает один и тот же документ сразу в нескольких заявках. */
export function markDoc(targets: Target[], id: string, done: boolean): void {
  for (const app of applications.get())
    if (targets.some((target) => isSame(app, target)))
      updateApplication(app, { docs: app.docs.map((doc) => (doc.id === id ? { ...doc, done } : doc)) })
}

export function removeApplication(target: Target): void {
  applications.set(applications.get().filter((app) => !isSame(app, target)))
}
