import { addDays, parseISODate } from './dates'
import { rollupDay, round1 } from './nutrients'
import type { LogEntry, Settings } from './types'

export type DayPoint = {
  date: string
  protein: number
  saturatedFat: number
  calories: number
  carbs: number
  fiber: number
  logged: boolean
}

export type WindowSummary = {
  dates: string[]
  points: DayPoint[]
  proteinAvg: number
  satFatAvg: number
  caloriesAvg: number
  carbsAvg: number
  fiberAvg: number
  proteinLoggedAvg: number
  satFatLoggedAvg: number
  caloriesLoggedAvg: number
  carbsLoggedAvg: number
  fiberLoggedAvg: number
  proteinHitDays: number
  satFatOverDays: number
  loggedDays: number
}

export type WeekAverage = {
  start: string
  end: string
  days: number
  loggedDays: number
  protein: number
  saturatedFat: number
  calories: number
  carbs: number
  fiber: number
}

export function summarizeWindow(dates: string[], entries: LogEntry[], settings: Settings): WindowSummary {
  const byDate = new Map<string, LogEntry[]>()
  for (const entry of entries) {
    const list = byDate.get(entry.date) ?? []
    list.push(entry)
    byDate.set(entry.date, list)
  }

  const points: DayPoint[] = dates.map((date) => {
    const dayEntries = byDate.get(date) ?? []
    const rollup = rollupDay(dayEntries)
    return {
      date,
      protein: round1(rollup.totals.protein),
      saturatedFat: round1(rollup.totals.saturatedFat),
      calories: Math.round(rollup.totals.calories),
      carbs: round1(rollup.totals.carbs),
      fiber: round1(rollup.totals.fiber),
      logged: dayEntries.length > 0,
    }
  })

  const logged = points.filter((point) => point.logged)
  return {
    dates,
    points,
    proteinAvg: average(points.map((point) => point.protein)),
    satFatAvg: average(points.map((point) => point.saturatedFat)),
    caloriesAvg: average(points.map((point) => point.calories)),
    carbsAvg: average(points.map((point) => point.carbs)),
    fiberAvg: average(points.map((point) => point.fiber)),
    proteinLoggedAvg: average(logged.map((point) => point.protein)),
    satFatLoggedAvg: average(logged.map((point) => point.saturatedFat)),
    caloriesLoggedAvg: average(logged.map((point) => point.calories)),
    carbsLoggedAvg: average(logged.map((point) => point.carbs)),
    fiberLoggedAvg: average(logged.map((point) => point.fiber)),
    proteinHitDays: points.filter((point) => point.protein >= round1(settings.proteinMin)).length,
    satFatOverDays: points.filter((point) => point.saturatedFat > round1(settings.satFatLimit)).length,
    loggedDays: logged.length,
  }
}

export function dayHitsGoals(point: DayPoint | undefined, settings: Settings): boolean {
  if (!point?.logged) return false
  return point.protein >= round1(settings.proteinMin) && point.saturatedFat <= round1(settings.satFatLimit)
}

/**
 * Consecutive days that hit the protein floor without going over the saturated fat limit.
 * Today does not break the streak until it qualifies or the day is over — a morning with
 * nothing logged yet keeps yesterday's run.
 */
export function goalStreak(points: DayPoint[], settings: Settings, today: string): number {
  const byDate = new Map(points.map((point) => [point.date, point]))
  let cursor = today
  if (!dayHitsGoals(byDate.get(cursor), settings)) cursor = addDays(today, -1)
  let streak = 0
  while (byDate.has(cursor)) {
    if (!dayHitsGoals(byDate.get(cursor), settings)) break
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function weekStartMonday(iso: string): string {
  const day = parseISODate(iso).getDay()
  const delta = day === 0 ? -6 : 1 - day
  return addDays(iso, delta)
}

export function weeklyAverages(points: DayPoint[]): WeekAverage[] {
  const groups = new Map<string, DayPoint[]>()
  for (const point of points) {
    const start = weekStartMonday(point.date)
    const list = groups.get(start) ?? []
    list.push(point)
    groups.set(start, list)
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([start, days]) => {
      const ordered = [...days].sort((a, b) => a.date.localeCompare(b.date))
      const logged = ordered.filter((point) => point.logged)
      return {
        start,
        end: ordered.at(-1)?.date ?? start,
        days: ordered.length,
        loggedDays: logged.length,
        protein: average(ordered.map((point) => point.protein)),
        saturatedFat: average(ordered.map((point) => point.saturatedFat)),
        calories: average(ordered.map((point) => point.calories)),
        carbs: average(ordered.map((point) => point.carbs)),
        fiber: average(ordered.map((point) => point.fiber)),
      }
    })
}

function average(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}
