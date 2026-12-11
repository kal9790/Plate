import { kgToLb } from './activity'
import { sessionSummary } from './strength'
import type { DayActivity, LiftSession } from './types'

export type TimelineRow = {
  date: string
  weightLb: number | null
  labels: string[]
}

export function buildTimeline(dates: string[], activity: DayActivity[], sessions: LiftSession[]): TimelineRow[] {
  const days = new Set(dates)
  const byDate = new Map<string, TimelineRow>()
  const ensure = (date: string) => {
    const existing = byDate.get(date)
    if (existing) return existing
    const row: TimelineRow = { date, weightLb: null, labels: [] }
    byDate.set(date, row)
    return row
  }
  for (const item of activity) {
    if (!days.has(item.date)) continue
    const row = ensure(item.date)
    if (item.weightKg != null) row.weightLb = kgToLb(item.weightKg)
    for (const workout of item.workouts) {
      const minutes = Number.isFinite(workout.minutes) ? Math.round(workout.minutes) : 0
      row.labels.push(minutes > 0 ? `${workout.type} · ${minutes} min` : workout.type)
    }
  }
  for (const session of sessions) {
    if (!days.has(session.date)) continue
    ensure(session.date).labels.push(sessionSummary(session))
  }
  return [...byDate.values()]
    .filter((row) => row.weightLb != null || row.labels.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
}
