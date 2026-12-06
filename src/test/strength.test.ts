import { describe, expect, it } from 'vitest'
import {
  bestSet,
  buildSession,
  builtinTemplates,
  estimated1Rm,
  exerciseHistory,
  findPreviousExercise,
  nextLoad,
  progressionHint,
  repTargetLabel,
  sessionSummary,
} from '../lib/strength'
import type { LiftExercise, LiftSession, LiftSet } from '../lib/types'

function set(weightLb: number | null, reps: number | null, done = true): LiftSet {
  return { id: `${weightLb}-${reps}-${done}`, weightLb, reps, done }
}

function exercise(partial: Partial<LiftExercise> & Pick<LiftExercise, 'name' | 'sets'>): LiftExercise {
  return {
    id: partial.name,
    setsTarget: partial.sets.length,
    repMin: 6,
    repMax: 8,
    gear: 'barbell',
    ...partial,
  }
}

function session(date: string, exercises: LiftExercise[], name = 'Push'): LiftSession {
  return {
    id: date,
    date,
    templateId: 'push',
    name,
    notes: '',
    exercises,
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('strength log', () => {
  it('ships the three-day split with the prescribed sets and reps', () => {
    const [push, pull, legs] = builtinTemplates()
    expect(push?.exercises.map((item) => item.name)).toEqual([
      'Barbell bench press',
      'Standing barbell overhead press',
      'Incline dumbbell press',
      'Dips',
      'Dumbbell lateral raise',
      'Dumbbell overhead triceps extension',
    ])
    expect(repTargetLabel(4, 6, 8)).toBe('4 × 6–8')
    expect(pull?.exercises[1]).toMatchObject({ name: 'One-arm dumbbell row, each side', sets: 4, repMin: 10, repMax: 10, gear: 'dumbbell' })
    expect(legs?.exercises.map((item) => item.gear)).toEqual(['barbell', 'barbell', 'dumbbell', 'machine', 'machine', 'bodyweight'])
    expect(push?.exercises[3]?.gear).toBe('bodyweight')
  })

  it('prefills from the last session and suggests more weight only when every set hit the top', () => {
    const bench = exercise({
      name: 'Barbell bench press',
      sets: [set(135, 8), set(135, 8), set(135, 8), set(135, 8)],
    })
    const raise = exercise({
      name: 'Dumbbell lateral raise',
      gear: 'dumbbell',
      repMin: 12,
      repMax: 15,
      sets: [set(20, 15), set(20, 15), set(20, 15)],
    })
    const dips = exercise({
      name: 'Dips',
      gear: 'bodyweight',
      repMin: 8,
      repMax: 12,
      sets: [set(0, 12), set(0, 12), set(0, 10)],
    })
    const history = [session('2026-11-18', [bench, raise, dips])]
    const next = buildSession(builtinTemplates()[0] ?? null, '2026-11-20', history, 5)
    const nextBench = next.exercises.find((item) => item.name === 'Barbell bench press')
    expect(nextBench?.sets).toHaveLength(4)
    expect(nextBench?.sets.every((item) => item.weightLb === 135 && item.reps === 8 && !item.done)).toBe(true)
    expect(progressionHint(bench, bench.sets)).toBe('Add weight · 140 lb')
    expect(progressionHint(raise, raise.sets)).toBe('Add weight · 22.5 lb')
    expect(progressionHint(dips, dips.sets)).toBeNull()
    expect(nextLoad('dumbbell', 25)).toBe(30)
    expect(nextLoad('barbell', 135)).toBe(140)
    expect(nextLoad('bodyweight', 0)).toBe(5)
    expect(progressionHint(bench, [set(135, 8), set(135, 6)])).toBeNull()
  })

  it('tracks the best set and estimated one-rep max without adding the sets together', () => {
    const sets = [set(135, 5), set(145, 8), set(0, 12)]
    expect(estimated1Rm(145, 8)).toBeCloseTo(145 * (1 + 8 / 30))
    expect(bestSet(sets)?.weightLb).toBe(145)
    const history = [
      session('2026-11-18', [exercise({ name: 'Barbell bench press', sets })]),
      session('2026-11-20', [exercise({ name: 'Barbell bench press', sets: [set(150, 3)] })]),
    ]
    const points = exerciseHistory(history, 'barbell bench press')
    expect(points.map((point) => point.date)).toEqual(['2026-11-20', '2026-11-18'])
    expect(points[0]?.best?.e1rm).toBeCloseTo(150 * (1 + 3 / 30))
    expect(findPreviousExercise(history, 'Barbell bench press', { date: '2026-11-20', id: '2026-11-20' })?.sets[0]?.weightLb).toBe(135)
    const summary = sessionSummary(session('2026-11-18', [exercise({ name: 'Barbell bench press', sets }), exercise({ name: 'Dips', sets: [set(0, 8)] })], 'Push'))
    expect(summary).toBe('Push · 2 exercises · 4 sets')
  })
})
