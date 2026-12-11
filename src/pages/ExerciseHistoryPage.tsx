import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ColumnChart } from '../components/ColumnChart'
import { PageHeader } from '../components/PageHeader'
import { useStore } from '../context/store'
import { getStrengthSessions } from '../lib/db'
import { formatShortDate, todayISO } from '../lib/dates'
import { formatNumber } from '../lib/format'
import { workoutPath } from '../lib/routes'
import { deloadSuggestion, exerciseHistory, type ExerciseHistoryPoint } from '../lib/strength'
import type { LiftSet } from '../lib/types'

export function ExerciseHistoryPage() {
  const params = useParams()
  const name = decodeURIComponent(params.name ?? '')
  const { ready } = useStore()
  const [points, setPoints] = useState<ExerciseHistoryPoint[] | null>(null)

  useEffect(() => {
    document.title = `${name || 'Exercise'} · Plate`
  }, [name])

  useEffect(() => {
    if (!ready || !name) return
    let cancelled = false
    getStrengthSessions()
      .then((sessions) => {
        if (!cancelled) setPoints(exerciseHistory(sessions, name))
      })
      .catch(() => {
        if (!cancelled) setPoints([])
      })
    return () => {
      cancelled = true
    }
  }, [name, ready])

  const peak = Math.max(...(points ?? []).map((point) => point.best?.e1rm ?? 0), 1)
  const chart = [...(points ?? [])].reverse().map((point) => ({
    date: point.date,
    value: Math.round(point.best?.e1rm ?? point.best?.weightLb ?? 0),
  }))
  const stall = points ? deloadSuggestion(points) : null

  return (
    <div>
      <PageHeader title={name || 'Exercise'} backTo={workoutPath(todayISO())} backLabel="Workout" subtitle="Best set and estimated 1RM. Open a day to edit it." />
      <div className="mt-4 px-4">
        {points == null ? <p className="text-sm text-muted">Loading history…</p> : null}
        {points?.length === 0 ? <p className="text-sm text-muted">No sets logged for this exercise yet.</p> : null}
        {chart.length > 0 ? (
          <section className="mb-4 rounded-3xl border border-line bg-elev px-4 py-4">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Estimated 1RM</h2>
            <div className="mt-3">
              <ColumnChart points={chart} tone="protein" unitLabel="lb e1RM" dense={chart.length > 10} axis={chart.length > 7 ? 'ends' : 'weekday'} />
            </div>
            {stall ? (
              <p className="mt-3 text-sm font-semibold text-sat">
                No new best in {stall.sessions} sessions. A deload near {stall.toLb % 1 === 0 ? stall.toLb : stall.toLb.toFixed(1)} lb can help.
              </p>
            ) : null}
          </section>
        ) : null}
        <ul className="grid gap-3">
          {(points ?? []).map((point) => (
            <li key={`${point.sessionId}-${point.date}`}>
              <Link to={workoutPath(point.date)} className="block rounded-3xl border border-line bg-elev px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{formatShortDate(point.date)}</span>
                  <span className="text-sm text-muted">{point.sessionName}</span>
                </div>
                <p className="mt-1 text-sm">{point.sets.map(setLabel).join(' · ') || 'No sets'}</p>
                {point.best ? (
                  <p className="mt-1 text-sm text-muted">
                    Best {formatLoad(point.best.weightLb)} × {formatNumber(point.best.reps, point.best.reps % 1 === 0 ? 0 : 1)}
                    {point.best.e1rm != null ? ` · e1RM ${formatNumber(point.best.e1rm, 0)} lb` : ''}
                  </p>
                ) : null}
                {point.best?.e1rm != null ? (
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg">
                    <div className="h-full rounded-full bg-protein" style={{ width: `${Math.max(8, (point.best.e1rm / peak) * 100)}%` }} />
                  </div>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function setLabel(set: LiftSet): string {
  const weight = set.weightLb == null ? '—' : formatLoad(set.weightLb)
  const reps = set.reps == null ? '—' : formatNumber(set.reps, set.reps % 1 === 0 ? 0 : 1)
  return `${weight} × ${reps}`
}

function formatLoad(weightLb: number): string {
  return formatNumber(weightLb, weightLb % 1 === 0 ? 0 : 1)
}
