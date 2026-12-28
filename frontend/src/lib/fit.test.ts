import { expect, test } from 'vitest'
import type { UniversityCard } from '../api/client'
import { fitParams, gaps, needs } from './fit'

const uni = (over: Partial<UniversityCard>) =>
  ({ sat_required: 'optional', sat_min: null, sat_p25: null, ielts_min: null, tuition_usd: 10_000, grant_level: null, ...over }) as UniversityCard
const me = { sat: 1300, ielts: 6.5, budget: 20_000 }

test('балл сравнивается с минимумом, а без него с нижней границей поступивших', () => {
  expect(gaps(uni({ sat_required: 'required', sat_min: 1350, sat_p25: 1200 }), me)).toEqual([{ kind: 'sat', need: 1350 }])
  expect(gaps(uni({ sat_required: 'required', sat_p25: 1520 }), me)).toEqual([{ kind: 'sat', need: 1520 }])
  expect(gaps(uni({ sat_required: 'required', sat_min: 1300 }), me)).toEqual([])
})

test('необязательный SAT и неизвестные требования не мешают', () => {
  expect(gaps(uni({ sat_required: 'optional', sat_min: 1500 }), me)).toEqual([])
  expect(gaps(uni({ sat_required: 'required' }), me)).toEqual([])
  expect(gaps(uni({ ielts_min: null }), { ...me, ielts: null })).toEqual([])
})

test('несданный экзамен считается недостающим', () => {
  expect(gaps(uni({ sat_required: 'required', sat_min: 1200, ielts_min: 6 }), { sat: null, ielts: null, budget: null })).toEqual([
    { kind: 'sat', need: 1200 },
    { kind: 'ielts', need: 6 },
  ])
})

test('нужные баллы: SAT называем, только если без него не примут', () => {
  expect(needs(uni({ sat_required: 'required', sat_p25: 1520, ielts_min: 7.5 }))).toEqual({ sat: 1520, ielts: 7.5 })
  expect(needs(uni({ sat_required: 'optional', sat_min: 1240, ielts_min: 6 }))).toEqual({ sat: null, ielts: 6 })
  expect(needs(uni({ sat_required: 'not_used', sat_min: 1240 }))).toEqual({ sat: null, ielts: null })
})

test('полный грант покрывает нехватку денег, скидка нет', () => {
  expect(gaps(uni({ tuition_usd: 60_000, grant_level: 'full' }), me)).toEqual([])
  expect(gaps(uni({ tuition_usd: 60_000, grant_level: 'partial' }), me)).toEqual([{ kind: 'budget', need: 60_000 }])
  expect(gaps(uni({ tuition_usd: null }), me)).toEqual([{ kind: 'budget', need: null }])
})

test('сервер получает те же условия', () => {
  expect(fitParams(me)).toEqual({ sat: 1300, ielts: 6.5, max_tuition_usd: 20_000, or_full_grant: true })
  expect(fitParams({ sat: null, ielts: null, budget: null })).toEqual({ sat: 400, ielts: 0, or_full_grant: true })
})
