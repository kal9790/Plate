import { useEffect, useState, type ReactNode } from 'react'
import { ColumnChart } from '../components/ColumnChart'
import { useStore } from '../context/store'
import { useHistory } from '../hooks/useDay'
import { kgToLb, weightTrend } from '../lib/activity'
import { getActivitiesBetween } from '../lib/db'
import { addDays, formatShortDate, todayISO } from '../lib/dates'
import { formatGrams, formatKcal, formatNumber } from '../lib/format'
import { round1 } from '../lib/nutrients'
import { cn } from '../lib/utils'
import type { DayActivity } from '../lib/types'

export function HistoryPage() {
  const { settings } = useStore()
  const [days, setDays] = useState<7 | 30>(7)
  const today = todayISO()
  const summary = useHistory(days, today)
  const [activity, setActivity] = useState<DayActivity[]>([])

  useEffect(() => {
    document.title = 'History · Plate'
  }, [])

  useEffect(() => {
    let cancelled = false
    getActivitiesBetween(addDays(today, -89), today)
      .then((rows) => {
        if (!cancelled) setActivity(rows)
      })
      .catch(() => {
        if (!cancelled) setActivity([])
      })
    return () => {
      cancelled = true
    }
  }, [today])

  const weights = activity
    .filter((item): item is DayActivity & { weightKg: number } => item.weightKg != null)
    .map((item) => ({ date: item.date, weightKg: item.weightKg }))
  const trend = weightTrend(weights)

  return (
    <div className="px-4">
      <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">Plate</p>
      <h1 className="font-display text-4xl leading-none tracking-tight">History</h1>
      <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-line/70 p-1">
        {([7, 30] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={days === option}
            onClick={() => setDays(option)}
            className={cn('h-10 rounded-xl text-sm font-semibold', days === option ? 'bg-ink text-bg' : 'text-muted')}
          >
            {option} days
          </button>
        ))}
      </div>
      {trend ? (
        <section className="mt-5 rounded-3xl border border-line bg-elev px-4 py-4">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Weight</h2>
            <p className="font-display text-3xl leading-none">
              {formatNumber(kgToLb(trend.latest.weightKg), 1)}
              <span className="ml-1 font-sans text-sm text-muted">lb</span>
            </p>
          </div>
          <p className="mt-1 text-sm text-muted">
            {formatShortDate(trend.latest.date)}
            {trend.changeKg != null && trend.earlier
              ? ` · ${trend.changeKg < 0 ? 'down' : 'up'} ${formatNumber(Math.abs(kgToLb(trend.changeKg)), 1)} lb since ${formatShortDate(trend.earlier.date)}`
              : ''}
          </p>
          <div className="mt-3">
            <ColumnChart
              points={weights
                .filter((point) => point.date >= addDays(today, -(days - 1)))
                .map((point) => ({ date: point.date, value: kgToLb(point.weightKg) }))}
              tone="ink"
              unitLabel="lb"
              dense={weights.filter((point) => point.date >= addDays(today, -(days - 1))).length > 10}
            />
          </div>
        </section>
      ) : null}
      {!summary || summary.loggedDays === 0 ? (
        <p className="mt-6 text-sm text-muted">Log a few days and the charts will fill in. Days with nothing logged count as zero.</p>
      ) : (
        <div className="mt-5 grid gap-4">
          <ChartCard
            title="Protein"
            average={formatGrams(summary.proteinAvg)}
            unit="g"
            detail={`Hit ${formatGrams(settings.proteinMin)}g on ${summary.proteinHitDays} of ${days} days`}
            logged={summary.loggedDays === days ? null : `On days you logged: ${formatGrams(summary.proteinLoggedAvg)}g`}
          >
            <ColumnChart
              points={summary.points.map((point) => ({ date: point.date, value: point.protein }))}
              target={settings.proteinMin}
              tone="protein"
              unitLabel="g protein"
              dense={days === 30}
            />
          </ChartCard>
          <ChartCard
            title="Saturated fat"
            average={formatGrams(summary.satFatAvg)}
            unit="g"
            detail={`Over ${formatGrams(settings.satFatLimit)}g on ${summary.satFatOverDays} of ${days} days`}
            logged={summary.loggedDays === days ? null : `On days you logged: ${formatGrams(summary.satFatLoggedAvg)}g`}
          >
            <ColumnChart
              points={summary.points.map((point) => ({
                date: point.date,
                value: point.saturatedFat,
                over: point.saturatedFat > round1(settings.satFatLimit),
              }))}
              target={settings.satFatLimit}
              tone="sat"
              unitLabel="g saturated fat"
              dense={days === 30}
            />
          </ChartCard>
          <ChartCard
            title="Calories"
            average={formatKcal(summary.caloriesAvg)}
            unit="kcal"
            detail={settings.calorieTarget == null ? 'No calorie target' : `Target ${formatKcal(settings.calorieTarget)} kcal`}
            logged={summary.loggedDays === days ? null : `On days you logged: ${formatKcal(summary.caloriesLoggedAvg)} kcal`}
          >
            <ColumnChart
              points={summary.points.map((point) => ({ date: point.date, value: point.calories }))}
              target={settings.calorieTarget}
              tone="ink"
              unitLabel="kcal"
              dense={days === 30}
            />
          </ChartCard>
          <p className="text-xs text-muted">Averages include days you did not log. The dashed line is the target. Tap a bar to open that day.</p>
        </div>
      )}
    </div>
  )
}

function ChartCard({
  title,
  average,
  unit,
  detail,
  logged,
  children,
}: {
  title: string
  average: string
  unit: string
  detail: string
  logged: string | null
  children: ReactNode
}) {
  return (
    <section className="rounded-3xl border border-line bg-elev px-4 py-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">{title}</h2>
        <p className="font-display text-3xl leading-none">
          {average}
          <span className="ml-1 font-sans text-sm text-muted">{unit}</span>
        </p>
      </div>
      <p className="mt-1 text-sm text-muted">Daily average</p>
      <div className="mt-3">{children}</div>
      <p className="mt-3 text-sm">{detail}</p>
      {logged ? <p className="text-sm text-muted">{logged}</p> : null}
    </section>
  )
}
