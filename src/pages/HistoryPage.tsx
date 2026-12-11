import { useEffect, useState, type ReactNode } from 'react'
import { ColumnChart } from '../components/ColumnChart'
import { useStore } from '../context/store'
import { useHistory } from '../hooks/useDay'
import { kgToLb, weightTrend } from '../lib/activity'
import { getActivitiesBetween, getEntriesBetween, getStrengthSessionsBetween } from '../lib/db'
import { addDays, dateRange, formatShortDate, todayISO } from '../lib/dates'
import { formatGrams, formatKcal, formatNumber } from '../lib/format'
import { goalStreak, summarizeWindow, weeklyAverages } from '../lib/history'
import { round1 } from '../lib/nutrients'
import { buildTimeline, type TimelineRow } from '../lib/timeline'
import { cn } from '../lib/utils'
import type { DayActivity } from '../lib/types'

const RANGES = [7, 30, 90] as const
type Range = (typeof RANGES)[number]

export function HistoryPage() {
  const { settings } = useStore()
  const [days, setDays] = useState<Range>(7)
  const today = todayISO()
  const summary = useHistory(days, today)
  const [activity, setActivity] = useState<DayActivity[]>([])
  const [timeline, setTimeline] = useState<TimelineRow[]>([])
  const [streak, setStreak] = useState<number | null>(null)

  useEffect(() => {
    document.title = 'History · Plate'
  }, [])

  useEffect(() => {
    let cancelled = false
    const start = addDays(today, -(days - 1))
    Promise.all([getActivitiesBetween(start, today), getStrengthSessionsBetween(start, today)])
      .then(([rows, sessions]) => {
        if (cancelled) return
        setActivity(rows)
        setTimeline(buildTimeline(dateRange(today, days), rows, sessions))
      })
      .catch(() => {
        if (!cancelled) {
          setActivity([])
          setTimeline([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [today, days])

  useEffect(() => {
    let cancelled = false
    const dates = dateRange(today, 400)
    const start = dates[0]
    const end = dates.at(-1)
    if (!start || !end) return
    getEntriesBetween(start, end)
      .then((entries) => {
        if (!cancelled) setStreak(goalStreak(summarizeWindow(dates, entries, settings).points, settings, today))
      })
      .catch(() => {
        if (!cancelled) setStreak(0)
      })
    return () => {
      cancelled = true
    }
  }, [today, settings])

  const weights = activity
    .filter((item): item is DayActivity & { weightKg: number } => item.weightKg != null)
    .map((item) => ({ date: item.date, weightKg: item.weightKg }))
  const trend = weightTrend(weights)
  const weeks = summary ? weeklyAverages(summary.points) : []
  const dense = days > 7

  return (
    <div className="px-4">
      <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">Plate</p>
      <h1 className="font-display text-4xl leading-none tracking-tight">History</h1>
      <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-line/70 p-1">
        {RANGES.map((option) => (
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

      <section className="mt-5 rounded-3xl border border-line bg-elev px-4 py-4">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Streak</h2>
          <p className="font-display text-3xl leading-none">
            {streak ?? '—'}
            <span className="ml-1 font-sans text-sm text-muted">{streak === 1 ? 'day' : 'days'}</span>
          </p>
        </div>
        <p className="mt-2 text-sm text-muted">
          Consecutive days at {formatGrams(settings.proteinMin)}g protein or more, without going over {formatGrams(settings.satFatLimit)}g saturated fat.
          Today still counts once it clears both.
        </p>
      </section>

      {trend ? (
        <section className="mt-4 rounded-3xl border border-line bg-elev px-4 py-4">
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
              dense={dense}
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
              dense={dense}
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
              dense={dense}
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
              dense={dense}
            />
          </ChartCard>
          <ChartCard
            title="Carbs"
            average={formatGrams(summary.carbsAvg)}
            unit="g"
            detail={settings.carbTarget == null ? 'No carb target' : `Target ${formatGrams(settings.carbTarget)}g`}
            logged={summary.loggedDays === days ? null : `On days you logged: ${formatGrams(summary.carbsLoggedAvg)}g`}
          >
            <ColumnChart
              points={summary.points.map((point) => ({ date: point.date, value: point.carbs }))}
              target={settings.carbTarget}
              tone="ink"
              unitLabel="g carbs"
              dense={dense}
            />
          </ChartCard>
          <ChartCard
            title="Fiber"
            average={formatGrams(summary.fiberAvg)}
            unit="g"
            detail={settings.fiberTarget == null ? 'No fiber target' : `Floor ${formatGrams(settings.fiberTarget)}g`}
            logged={summary.loggedDays === days ? null : `On days you logged: ${formatGrams(summary.fiberLoggedAvg)}g`}
          >
            <ColumnChart
              points={summary.points.map((point) => ({ date: point.date, value: point.fiber }))}
              target={settings.fiberTarget}
              tone="protein"
              unitLabel="g fiber"
              dense={dense}
            />
          </ChartCard>
          <section className="rounded-3xl border border-line bg-elev px-4 py-4">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Weekly averages</h2>
            <p className="mt-1 text-sm text-muted">Each week starts Monday. Empty days in the window count as zero, same as the charts.</p>
            <div className="mt-3">
              <ColumnChart
                points={weeks.map((week) => ({ date: week.start, value: week.protein }))}
                target={settings.proteinMin}
                tone="protein"
                unitLabel="g protein"
                axis="ends"
                dense={weeks.length > 8}
              />
            </div>
            <ul className="mt-3 grid gap-2">
              {weeks.map((week) => (
                <li key={week.start} className="text-sm">
                  <span className="font-semibold">
                    {formatShortDate(week.start)}–{formatShortDate(week.end)}
                  </span>
                  <span className="mt-0.5 block text-muted">
                    {formatGrams(week.protein)}g protein · {formatGrams(week.saturatedFat)}g sat · {formatKcal(week.calories)} kcal · {formatGrams(week.carbs)}g carbs · {formatGrams(week.fiber)}g fiber
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <p className="text-xs text-muted">Averages include days you did not log. The dashed line is the target. Tap a bar to open that day.</p>
        </div>
      )}

      <section className="mt-5 rounded-3xl border border-line bg-elev px-4 py-4">
        <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Timeline</h2>
        <p className="mt-1 text-sm text-muted">Body weight and workouts from this window, on the same days.</p>
        {timeline.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No weigh-ins or workouts in this range yet.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {timeline.map((row) => (
              <li key={row.date}>
                <p className="font-semibold">{formatShortDate(row.date)}</p>
                {row.weightLb != null ? <p className="text-sm">{formatNumber(row.weightLb, 1)} lb</p> : null}
                {row.labels.map((label, index) => (
                  <p key={`${label}-${index}`} className="text-sm text-muted">
                    {label}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>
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
