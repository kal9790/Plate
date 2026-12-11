import { formatNumber } from './format'
import { newId } from './ids'
import type { LiftExercise, LiftGear, LiftSession, LiftSet, LiftTemplate, LiftTemplateExercise } from './types'

const DUMBBELL_STEPS = [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 120, 130, 140, 150]

function exercise(name: string, sets: number, repMin: number, repMax: number, gear: LiftGear): LiftTemplateExercise {
  return { id: newId(), name, sets, repMin, repMax, gear }
}

export function builtinTemplates(now = 0): LiftTemplate[] {
  return [
    {
      id: 'push',
      name: 'Push',
      sort: 0,
      updatedAt: now,
      exercises: [
        exercise('Barbell bench press', 4, 6, 8, 'barbell'),
        exercise('Standing barbell overhead press', 4, 6, 8, 'barbell'),
        exercise('Incline dumbbell press', 3, 8, 10, 'dumbbell'),
        exercise('Dips', 3, 8, 12, 'bodyweight'),
        exercise('Dumbbell lateral raise', 3, 12, 15, 'dumbbell'),
        exercise('Dumbbell overhead triceps extension', 3, 10, 12, 'dumbbell'),
      ],
    },
    {
      id: 'pull',
      name: 'Pull',
      sort: 1,
      updatedAt: now,
      exercises: [
        exercise('Pull-ups', 4, 6, 10, 'bodyweight'),
        exercise('One-arm dumbbell row, each side', 4, 10, 10, 'dumbbell'),
        exercise('Chin-ups', 3, 6, 10, 'bodyweight'),
        exercise('Bent-over dumbbell rear delt fly', 3, 12, 15, 'dumbbell'),
        exercise('Dumbbell curl', 3, 10, 12, 'dumbbell'),
        exercise('Dumbbell hammer curl', 3, 10, 12, 'dumbbell'),
      ],
    },
    {
      id: 'legs',
      name: 'Legs',
      sort: 2,
      updatedAt: now,
      exercises: [
        exercise('Barbell back squat', 4, 6, 8, 'barbell'),
        exercise('Barbell Romanian deadlift', 4, 8, 8, 'barbell'),
        exercise('Dumbbell Bulgarian split squat, each leg', 3, 8, 10, 'dumbbell'),
        exercise('Leg curl', 3, 12, 12, 'machine'),
        exercise('Leg extension', 3, 12, 15, 'machine'),
        exercise('Hanging knee raise', 3, 10, 15, 'bodyweight'),
      ],
    },
  ]
}

export function exerciseKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function repTargetLabel(sets: number, repMin: number, repMax: number): string {
  const reps = repMin === repMax ? `${repMin}` : `${repMin}–${repMax}`
  return `${sets} × ${reps}`
}

export function sessionSummary(session: LiftSession): string {
  const exercises = session.exercises.length
  const sets = session.exercises.reduce((sum, item) => sum + item.sets.length, 0)
  const exerciseLabel = exercises === 1 ? 'exercise' : 'exercises'
  const setLabel = sets === 1 ? 'set' : 'sets'
  return `${session.name} · ${exercises} ${exerciseLabel} · ${sets} ${setLabel}`
}

export function estimated1Rm(weightLb: number, reps: number): number | null {
  if (!Number.isFinite(weightLb) || !Number.isFinite(reps) || weightLb <= 0 || reps < 1) return null
  return weightLb * (1 + reps / 30)
}

export type BestSet = { weightLb: number; reps: number; e1rm: number | null }

export function bestSet(sets: LiftSet[]): BestSet | null {
  let best: BestSet | null = null
  for (const set of sets) {
    if (set.weightLb == null || set.reps == null || set.reps < 1) continue
    const e1rm = estimated1Rm(set.weightLb, set.reps)
    const candidate: BestSet = { weightLb: set.weightLb, reps: set.reps, e1rm }
    if (!best) {
      best = candidate
      continue
    }
    const score = candidate.e1rm ?? (candidate.weightLb <= 0 ? candidate.reps : 0)
    const current = best.e1rm ?? (best.weightLb <= 0 ? best.reps : 0)
    if (score > current) best = candidate
  }
  return best
}

export function nextLoad(gear: LiftGear, weightLb: number): number {
  const current = Number.isFinite(weightLb) ? weightLb : 0
  if (gear === 'dumbbell') {
    const step = DUMBBELL_STEPS.find((item) => item > current + 0.01)
    return step ?? current + 10
  }
  return (current <= 0 ? 0 : current) + 5
}

export function progressionHint(exercise: Pick<LiftExercise, 'repMax' | 'gear'>, sets: LiftSet[]): string | null {
  if (sets.length === 0) return null
  const topped = sets.every((set) => set.reps != null && set.reps >= exercise.repMax)
  if (!topped) return null
  const weight = [...sets].reverse().find((set) => set.weightLb != null)?.weightLb ?? 0
  const next = nextLoad(exercise.gear, weight)
  return `Add weight · ${formatNumber(next, next % 1 === 0 ? 0 : 1)} lb`
}

export function lastSetLabel(sets: LiftSet[]): string | null {
  const set = [...sets].reverse().find((item) => item.weightLb != null || item.reps != null)
  if (!set) return null
  const weight = set.weightLb == null ? '—' : formatNumber(set.weightLb, set.weightLb % 1 === 0 ? 0 : 1)
  const reps = set.reps == null ? '—' : formatNumber(set.reps, set.reps % 1 === 0 ? 0 : 1)
  return `Last: ${weight} × ${reps}`
}

export function findPreviousExercise(sessions: LiftSession[], name: string, before: { date: string; id?: string }): LiftExercise | null {
  const key = exerciseKey(name)
  const earlier = sessions
    .filter((session) => session.date < before.date || (session.date === before.date && before.id != null && session.id !== before.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  for (let index = earlier.length - 1; index >= 0; index -= 1) {
    const found = earlier[index]?.exercises.find((item) => exerciseKey(item.name) === key)
    if (found) return found
  }
  return null
}

export function buildSession(template: LiftTemplate | null, date: string, history: LiftSession[], now = Date.now()): LiftSession {
  const id = newId()
  const exercises = (template?.exercises ?? []).map((item) => exerciseFromTemplate(item, history, date, id))
  return {
    id,
    date,
    templateId: template?.id ?? null,
    name: template?.name ?? 'Workout',
    notes: '',
    exercises,
    createdAt: now,
    updatedAt: now,
  }
}

function exerciseFromTemplate(item: LiftTemplateExercise, history: LiftSession[], date: string, sessionId: string): LiftExercise {
  const previous = findPreviousExercise(history, item.name, { date, id: sessionId })
  return {
    id: newId(),
    name: item.name,
    setsTarget: item.sets,
    repMin: item.repMin,
    repMax: item.repMax,
    gear: item.gear,
    sets: Array.from({ length: Math.max(1, item.sets) }, (_, index) => {
      const prior = previous?.sets[index] ?? previous?.sets.at(-1)
      return {
        id: newId(),
        weightLb: prior?.weightLb ?? null,
        reps: prior?.reps ?? null,
        done: false,
      }
    }),
  }
}

export function blankExercise(name: string, gear: LiftGear = 'barbell'): LiftExercise {
  return {
    id: newId(),
    name: name.trim() || 'Exercise',
    setsTarget: 3,
    repMin: 8,
    repMax: 12,
    gear,
    sets: [blankSet(), blankSet(), blankSet()],
  }
}

export function blankSet(from?: LiftSet): LiftSet {
  return { id: newId(), weightLb: from?.weightLb ?? null, reps: null, done: false }
}

export type ExerciseHistoryPoint = {
  date: string
  sessionId: string
  sessionName: string
  sets: LiftSet[]
  best: BestSet | null
}

export function copySessionOntoDate(source: LiftSession, date: string, now = Date.now()): LiftSession {
  return {
    id: newId(),
    date,
    templateId: source.templateId,
    name: source.name,
    notes: '',
    exercises: source.exercises.map((exercise) => ({
      ...exercise,
      id: newId(),
      sets: exercise.sets.map((set) => ({
        id: newId(),
        weightLb: set.weightLb,
        reps: set.reps,
        done: false,
      })),
    })),
    createdAt: now,
    updatedAt: now,
  }
}

export function latestCopyableSession(sessions: LiftSession[], date: string): LiftSession | null {
  const sorted = [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  return sorted.find((session) => session.date < date) ?? sorted.find((session) => session.date === date) ?? null
}

export type RecordMarks = { weight: boolean; e1rm: boolean }

export function recordMarks(history: LiftSession[], name: string, sets: LiftSet[], sessionId: string): RecordMarks {
  const prior = exerciseHistory(
    history.filter((session) => session.id !== sessionId),
    name,
  )
  let bestWeight = 0
  let bestE1 = 0
  let anyWeight = false
  let anyE1 = false
  for (const point of prior) {
    if (point.best && point.best.weightLb > 0) {
      anyWeight = true
      bestWeight = Math.max(bestWeight, point.best.weightLb)
    }
    if (point.best?.e1rm != null) {
      anyE1 = true
      bestE1 = Math.max(bestE1, point.best.e1rm)
    }
  }
  const current = bestSet(sets)
  if (!current || current.weightLb <= 0) return { weight: false, e1rm: false }
  return {
    weight: anyWeight && current.weightLb > bestWeight + 0.01,
    e1rm: current.e1rm != null && anyE1 && current.e1rm > bestE1 + 0.05,
  }
}

export type DeloadSuggestion = { fromLb: number; toLb: number; sessions: number }

/** Last three logged bests did not improve. Suggest about 10% less, stepped to 2.5 lb. */
export function deloadSuggestion(points: ExerciseHistoryPoint[]): DeloadSuggestion | null {
  const chronological = [...points]
    .filter((point) => point.best != null && point.best.weightLb > 0 && point.best.e1rm != null)
    .sort((a, b) => a.date.localeCompare(b.date))
  const recent = chronological.slice(-3)
  if (recent.length < 3) return null
  const values = recent.map((point) => point.best?.e1rm ?? 0)
  const improved = values[1]! > values[0]! + 0.25 || values[2]! > Math.max(values[0]!, values[1]!) + 0.25
  if (improved) return null
  const fromLb = recent[2]?.best?.weightLb ?? 0
  if (fromLb <= 0) return null
  let toLb = Math.round((fromLb * 0.9) / 2.5) * 2.5
  if (toLb >= fromLb) toLb = Math.max(2.5, fromLb - 5)
  return { fromLb, toLb: Math.max(2.5, toLb), sessions: 3 }
}

export function exerciseHistory(sessions: LiftSession[], name: string): ExerciseHistoryPoint[] {
  const key = exerciseKey(name)
  const points: ExerciseHistoryPoint[] = []
  for (const session of sessions) {
    const exercise = session.exercises.find((item) => exerciseKey(item.name) === key)
    if (!exercise) continue
    points.push({
      date: session.date,
      sessionId: session.id,
      sessionName: session.name,
      sets: exercise.sets,
      best: bestSet(exercise.sets),
    })
  }
  return points.sort((a, b) => b.date.localeCompare(a.date))
}
