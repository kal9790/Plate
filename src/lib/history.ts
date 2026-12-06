import { rollupDay, round1 } from './nutrients'
import type { LogEntry, Settings } from './types'

export type DayPoint = {
  date: string
  protein: number
  saturatedFat: number
  calories: number
  logged: boolean
}

export type WindowSummary = {
  dates: string[]
  points: DayPoint[]
  proteinAvg: number
  satFatAvg: number
  caloriesAvg: number
  proteinLoggedAvg: number
  satFatLoggedAvg: number
  caloriesLoggedAvg: number
  proteinHitDays: number
  satFatOverDays: number
  loggedDays: number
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
    proteinLoggedAvg: average(logged.map((point) => point.protein)),
    satFatLoggedAvg: average(logged.map((point) => point.saturatedFat)),
    caloriesLoggedAvg: average(logged.map((point) => point.calories)),
    proteinHitDays: points.filter((point) => point.protein >= round1(settings.proteinMin)).length,
    satFatOverDays: points.filter((point) => point.saturatedFat > round1(settings.satFatLimit)).length,
    loggedDays: logged.length,
  }
}

function average(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}
