import { cleanAchievements, type Achievement } from './achievement'
import { createStore } from './store'

/** null — экзамен не сдан или бюджет не указан. */
export interface Profile {
  sat: number | null
  ielts: number | null
  budget: number | null // доллары в год
  unt: number | null // ЕНТ
  gpa: number | null // средний балл аттестата
  achievements: Achievement[]
}

export const RANGES = {
  sat: { min: 400, max: 1600, step: 10 },
  ielts: { min: 0, max: 9, step: 0.5 },
  budget: { min: 0, max: 80_000, step: 1000 },
  unt: { min: 0, max: 140, step: 1 },
  gpa: { min: 2, max: 5, step: 0.1 },
}

export const profile = createStore('uniscout.profile', (raw): Profile => {
  const saved = (raw ?? {}) as Record<string, unknown>
  const score = (key: keyof typeof RANGES) => {
    const value = saved[key]
    return typeof value === 'number' && value >= RANGES[key].min && value <= RANGES[key].max ? value : null
  }
  return {
    sat: score('sat'),
    ielts: score('ielts'),
    budget: score('budget'),
    unt: score('unt'),
    gpa: score('gpa'),
    achievements: cleanAchievements(saved.achievements),
  }
})

/** Есть ли с чем сравнивать требования вузов. */
export const hasScores = (p: Pick<Profile, 'sat' | 'ielts' | 'budget'>) =>
  p.sat !== null || p.ielts !== null || p.budget !== null
