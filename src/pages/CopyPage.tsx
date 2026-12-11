import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useStore } from '../context/store'
import { getEntriesBetween, putEntries, deleteEntries, rememberPortions } from '../lib/db'
import { addDays, formatFullDate, isISODate, todayISO } from '../lib/dates'
import { formatGrams, formatKcal } from '../lib/format'
import { cloneEntriesForMeal } from '../lib/foods'
import { isMeal, mealLabel } from '../lib/meals'
import { rollupDay } from '../lib/nutrients'
import { dayPath } from '../lib/routes'
import type { LogEntry } from '../lib/types'

export function CopyPage() {
  const params = useParams()
  const navigate = useNavigate()
  const { refresh, showToast, activeDate } = useStore()
  const date = isISODate(params.date) ? params.date : activeDate
  const meal = isMeal(params.meal) ? params.meal : 'breakfast'
  const [groups, setGroups] = useState<{ date: string; entries: LogEntry[] }[]>([])

  useEffect(() => {
    document.title = `Copy ${mealLabel(meal)} · Plate`
    const end = todayISO()
    const start = addDays(end, -21)
    let cancelled = false
    getEntriesBetween(start, end).then((entries) => {
      if (cancelled) return
      const map = new Map<string, LogEntry[]>()
      for (const entry of entries) {
        if (entry.meal !== meal || entry.date === date) continue
        const list = map.get(entry.date) ?? []
        list.push(entry)
        map.set(entry.date, list)
      }
      const next = [...map.entries()]
        .sort((a, b) => (a[0] < b[0] ? 1 : -1))
        .map(([day, dayEntries]) => ({ date: day, entries: dayEntries }))
      setGroups(next)
    })
    return () => {
      cancelled = true
    }
  }, [date, meal])

  async function copy(entries: LogEntry[]) {
    const clones = cloneEntriesForMeal(entries, date, meal)
    await putEntries(clones)
    await rememberPortions(clones)
    refresh()
    showToast({
      message: `Copied ${clones.length} to ${mealLabel(meal)}`,
      undo: () => {
        void deleteEntries(clones.map((entry) => entry.id)).then(() => refresh())
      },
    })
    navigate(dayPath(date))
  }

  return (
    <div className="px-4">
      <PageHeader
        title={`Copy ${mealLabel(meal)}`}
        backTo={dayPath(date)}
        subtitle="From another day in the last three weeks. Items are added, not replaced."
      />
      {groups.length === 0 ? (
        <p className="mt-5 text-sm text-muted">No earlier {mealLabel(meal).toLowerCase()} to copy.</p>
      ) : (
        <ul className="mt-4">
          {groups.map((group) => {
            const totals = rollupDay(group.entries).totals
            return (
              <li key={group.date} className="border-b border-line">
                <button type="button" onClick={() => void copy(group.entries)} className="flex min-h-16 w-full items-center justify-between gap-3 py-3 text-left">
                  <span>
                    <span className="block font-medium">{formatFullDate(group.date)}</span>
                    <span className="block text-sm text-muted">
                      {group.entries.length} item{group.entries.length === 1 ? '' : 's'}
                    </span>
                  </span>
                  <span className="text-right text-sm text-muted">
                    {formatKcal(totals.calories)} kcal
                    <span className="block">{formatGrams(totals.protein)}g protein</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
