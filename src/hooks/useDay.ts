import { useEffect, useState } from 'react'
import { useStore } from '../context/store'
import { getActivity, getDay, getEntriesBetween, getEntriesByDate } from '../lib/db'
import { dateRange } from '../lib/dates'
import { summarizeWindow, type WindowSummary } from '../lib/history'
import type { DayActivity, LogEntry } from '../lib/types'

export function useDay(date: string) {
  const { ready, revision } = useStore()
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [creatine, setCreatine] = useState(false)
  const [activity, setActivity] = useState<DayActivity | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    Promise.all([getEntriesByDate(date), getDay(date), getActivity(date)])
      .then(([nextEntries, day, nextActivity]) => {
        if (cancelled) return
        setEntries(nextEntries)
        setCreatine(day?.creatineTaken ?? false)
        setActivity(nextActivity ?? null)
        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [date, ready, revision])

  return { entries, creatine, activity, loading, setCreatine }
}

export function useHistory(days: number, endDate: string): WindowSummary | null {
  const { ready, revision, settings } = useStore()
  const [summary, setSummary] = useState<WindowSummary | null>(null)

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    const dates = dateRange(endDate, days)
    const start = dates[0]
    const end = dates.at(-1)
    if (!start || !end) return
    getEntriesBetween(start, end)
      .then((entries) => {
        if (!cancelled) setSummary(summarizeWindow(dates, entries, settings))
      })
      .catch(() => {
        if (!cancelled) setSummary(summarizeWindow(dates, [], settings))
      })
    return () => {
      cancelled = true
    }
  }, [days, endDate, ready, revision, settings])

  return summary
}
