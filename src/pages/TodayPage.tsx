import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BackupStatusLine } from '../components/BackupStatusLine'
import { ComboList, QuickAddForm } from '../components/LogShortcuts'
import { Meter } from '../components/Meter'
import { Input } from '../components/ui/input'
import { useStore } from '../context/store'
import { useDay } from '../hooks/useDay'
import { effectiveCalorieTarget, parseActivityPayload } from '../lib/activity'
import { serializeBackup } from '../lib/backup'
import { comboEntries, comboFromEntries } from '../lib/combos'
import {
  deleteEntries,
  deleteMealCombo,
  exportData,
  getMealCombos,
  getStrengthSessionsByDate,
  putActivity,
  putDay,
  putEntries,
  putEntry,
  putMealCombo,
  rememberPortions,
} from '../lib/db'
import { addDays, dayTitle, formatFullDate, isISODate, todayISO } from '../lib/dates'
import { backupFilename, deliverBackupFile } from '../lib/shareBackup'
import { buildQuickEntry } from '../lib/quickAdd'
import { mealLabel, suggestMeal } from '../lib/meals'
import { entryAmountLabel, formatGrams, formatKcal, formatMg, formatNumber } from '../lib/format'
import { MEALS } from '../lib/meals'
import type { DayActivity, LiftSession, Meal, MealCombo } from '../lib/types'
import {
  ceilingStatus,
  floorStatus,
  proteinStatus,
  rollupDay,
  satFatStatus,
} from '../lib/nutrients'
import { addPath, breakdownPath, copyPath, dayPath, entryPath, workoutPath } from '../lib/routes'
import { sessionSummary } from '../lib/strength'
import { sugarLimitForDate } from '../lib/settings'
import { cn } from '../lib/utils'
import { IconChevron } from '../components/icons'
export function TodayPage() {
  const params = useParams()
  const today = todayISO()
  const date = isISODate(params.date) ? params.date : today
  const { settings, foods, setActiveDate, refresh, showToast, lastBackupAt, markBackedUp, removeEntry, restoreFood, revision } = useStore()
  const [combos, setCombos] = useState<MealCombo[]>([])
  const [comboMeal, setComboMeal] = useState<Meal | null>(null)
  const [comboName, setComboName] = useState('')
  const { entries, creatine, activity, setCreatine } = useDay(date)
  const sessions = useStrengthSessions(date)
  const rollup = rollupDay(entries)
  const protein = proteinStatus(rollup.totals.protein, settings.proteinMin, settings.proteinMax)
  const satFat = satFatStatus(rollup.totals.saturatedFat, settings.satFatAimMin, settings.satFatLimit)
  const sugarLimit = sugarLimitForDate(settings, date)
  const calorieTarget = effectiveCalorieTarget(settings, activity)

  useEffect(() => {
    document.title = `${dayTitle(date)} · Plate`
    setActiveDate(date)
  }, [date, setActiveDate])

  useEffect(() => {
    let cancelled = false
    getMealCombos()
      .then((next) => {
        if (!cancelled) setCombos(next)
      })
      .catch(() => {
        if (!cancelled) setCombos([])
      })
    return () => {
      cancelled = true
    }
  }, [revision])

  async function saveBackup() {
    try {
      const backup = await exportData()
      const result = await deliverBackupFile(serializeBackup(backup), backupFilename(todayISO()), navigator)
      if (result === 'cancelled') return
      await markBackedUp()
      showToast({ message: result === 'shared' ? 'Backup ready to save' : 'Backup downloaded' })
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : 'Could not back up.' })
    }
  }

  async function logQuick(input: { label: string; calories: number; protein: number; saturatedFat: number; carbs: number; fiber: number }) {
    const target = suggestMeal(new Date().getHours())
    const entry = buildQuickEntry({ ...input, date, meal: target })
    await putEntry(entry)
    refresh()
    showToast({
      message: `Added ${entry.name} to ${mealLabel(target)}`,
      undo: () => {
        void removeEntry(entry.id)
      },
    })
  }

  async function logCombo(combo: MealCombo) {
    const target = combo.meal ?? suggestMeal(new Date().getHours())
    const result = comboEntries(combo, foods, { date, meal: target })
    if (result.entries.length === 0) {
      showToast({ message: result.missing.length ? `Missing ${result.missing.join(', ')}` : 'That combo has nothing to log.' })
      return
    }
    const previousFoods = result.foods.map((food) => ({ ...food }))
    await putEntries(result.entries)
    await rememberPortions(result.entries)
    refresh()
    showToast({
      message: `Logged ${combo.name} to ${mealLabel(target)}`,
      undo: () => {
        void deleteEntries(result.entries.map((entry) => entry.id)).then(async () => {
          await Promise.all(previousFoods.map((food) => restoreFood(food)))
          refresh()
        })
      },
    })
  }

  async function saveMealCombo(mealId: Meal) {
    const combo = comboFromEntries(comboName, rollup.byMeal[mealId].entries, foods, mealId)
    if (!combo) {
      showToast({ message: 'Log saved foods in this meal before making a combo.' })
      return
    }
    await putMealCombo(combo)
    setComboMeal(null)
    setComboName('')
    refresh()
    showToast({ message: `Saved ${combo.name}` })
  }

  async function pasteActivity() {
    try {
      const text = await navigator.clipboard.readText()
      const next = parseActivityPayload(text)
      await putActivity(next)
      refresh()
      showToast({ message: `Saved activity for ${next.date}` })
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : 'Could not read the clipboard.' })
    }
  }

  async function toggleCreatine() {
    const next = !creatine
    setCreatine(next)
    await putDay({ date, creatineTaken: next })
    refresh()
  }

  return (
    <div className="px-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">Plate</p>
        {date !== today ? (
          <Link to="/" className="min-h-10 text-sm font-semibold text-protein">
            Back to today
          </Link>
        ) : null}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <Link to={dayPath(addDays(date, -1))} aria-label="Previous day" className="grid size-12 place-items-center rounded-2xl border border-line bg-elev">
          <IconChevron className="size-6" />
        </Link>
        <div className="min-w-0 text-center">
          <h1 className="font-display text-4xl leading-none tracking-tight">{dayTitle(date)}</h1>
          <p className="mt-1 text-sm text-muted">{formatFullDate(date)}</p>
          {date === today ? <BackupStatusLine lastBackupAt={lastBackupAt} onSave={() => void saveBackup()} /> : null}
        </div>
        <Link to={dayPath(addDays(date, 1))} aria-label="Next day" className="grid size-12 place-items-center rounded-2xl border border-line bg-elev">
          <IconChevron direction="right" className="size-6" />
        </Link>
      </div>

      <div className="mt-5 grid gap-3">
        <GoalCard
          to={breakdownPath(date, 'protein')}
          label="Protein"
          range={`${formatGrams(protein.min)}–${formatGrams(protein.max)}g`}
          value={formatGrams(protein.grams)}
          tone="protein"
          status={
            protein.state === 'under'
              ? `${formatGrams(protein.remainingToMin)}g to ${formatGrams(protein.min)}`
              : protein.state === 'over'
                ? `${formatGrams(protein.overMax)}g above ${formatGrams(protein.max)}`
                : 'In range'
          }
          meter={<Meter value={protein.grams} max={protein.max || 1} tick={protein.min} tone="protein" />}
        />
        <GoalCard
          to={breakdownPath(date, 'saturatedFat')}
          label="Saturated fat"
          range={`Limit ${formatGrams(satFat.limit)}g`}
          value={formatGrams(satFat.grams)}
          tone={satFat.state === 'over' ? 'over' : 'sat'}
          alarm={satFat.state === 'over'}
          status={
            satFat.state === 'over'
              ? `${formatGrams(satFat.overBy)}g over`
              : `${formatGrams(Math.max(0, satFat.room))}g left`
          }
          detail={
            satFat.state === 'under-aim' && satFat.grams > 0
              ? `Under the ${formatGrams(satFat.aimMin)}g aim`
              : `Aim ${formatGrams(satFat.aimMin)}–${formatGrams(satFat.limit)}g`
          }
          meter={
            <Meter
              value={satFat.grams}
              max={satFat.limit || 1}
              tick={satFat.aimMin}
              tone={satFat.state === 'over' ? 'over' : 'sat'}
            />
          }
        />
      </div>

      <p className="mt-3 text-xs text-muted">Tap a number to see which foods added it.</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <MiniStat
          to={breakdownPath(date, 'calories')}
          className="col-span-2"
          label="Calories"
          value={formatKcal(rollup.totals.calories)}
          unit="kcal"
          detail={calorieDetail(rollup.totals.calories, calorieTarget, activity?.activeKcal ?? null, settings.addActiveCalories)}
          warn={calorieTarget != null && rollup.totals.calories > calorieTarget}
        />
        <MiniStat to={breakdownPath(date, 'carbs')} label="Carbs" value={formatGrams(rollup.totals.carbs)} unit="g" detail={ceilingDetail(rollup.totals.carbs, settings.carbTarget, 'g')} warn={isOver(rollup.totals.carbs, settings.carbTarget)} />
        <MiniStat to={breakdownPath(date, 'fat')} label="Fat" value={formatGrams(rollup.totals.fat)} unit="g" detail={ceilingDetail(rollup.totals.fat, settings.fatTarget, 'g')} warn={isOver(rollup.totals.fat, settings.fatTarget)} />
        <MiniStat to={breakdownPath(date, 'fiber')} label="Fiber" value={formatGrams(rollup.totals.fiber)} unit="g" detail={fiberDetail(rollup.totals.fiber, settings.fiberTarget)} />
        <MiniStat
          to={breakdownPath(date, 'sugar')}
          label={rollup.addedSugarCoverage === 'full' ? 'Added sugar' : 'Sugar'}
          value={formatGrams(rollup.trackedSugar)}
          unit="g"
          detail={sugarDetail(rollup.addedSugarCoverage, sugarLimit.grams, rollup.trackedSugar, sugarLimit.weekday)}
          warn={sugarLimit.grams != null && rollup.trackedSugar > sugarLimit.grams}
        />
        <MiniStat
          to={breakdownPath(date, 'sodium')}
          className="col-span-2"
          label="Sodium"
          value={formatMg(rollup.totals.sodium)}
          unit="mg"
          detail={ceilingDetail(rollup.totals.sodium, settings.sodiumLimit, 'mg', 0)}
          warn={isOver(rollup.totals.sodium, settings.sodiumLimit, 0)}
        />
      </div>

      <ActivityCard activity={activity} onPaste={() => void pasteActivity()} promptPaste={date === today && !activity} />
      <WorkoutCard date={date} sessions={sessions} />

      <button
        type="button"
        role="checkbox"
        aria-checked={creatine}
        onClick={() => void toggleCreatine()}
        className="mt-3 flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-elev px-4 text-left"
      >
        <span
          className={cn(
            'grid size-7 place-items-center rounded-lg border',
            creatine ? 'border-protein bg-protein text-bg' : 'border-line bg-bg',
          )}
        >
          {creatine ? '✓' : ''}
        </span>
        <span>
          <span className="block font-semibold">Creatine</span>
          <span className="text-sm text-muted">{creatine ? 'Taken' : 'Not logged yet'}</span>
        </span>
      </button>

      {entries.length === 0 ? (
        <p className="mt-5 text-sm text-muted">Nothing logged yet. Add a meal and the day starts filling in.</p>
      ) : null}

      <div className="mt-4">
        {MEALS.map((meal) => {
          const bucket = rollup.byMeal[meal.id]
          return (
            <section key={meal.id} className="border-t border-line py-3">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold">{meal.label}</h2>
                {bucket.entries.length > 0 ? (
                  <span className="text-sm text-muted">{formatGrams(bucket.totals.protein)}g protein</span>
                ) : null}
                <div className="ml-auto flex items-center gap-1">
                  {bucket.entries.length > 0 ? (
                    <button type="button" className="inline-flex h-10 items-center px-2 text-sm font-semibold text-muted" onClick={() => setComboMeal(meal.id)}>
                      Combo
                    </button>
                  ) : null}
                  <Link to={copyPath(date, meal.id)} className="inline-flex h-10 items-center px-2 text-sm font-semibold text-muted">
                    Copy
                  </Link>
                  <Link to={addPath(date, meal.id)} className="inline-flex h-10 items-center rounded-xl bg-ink px-3 text-sm font-semibold text-bg">
                    Add
                  </Link>
                </div>
              </div>
              {comboMeal === meal.id ? (
                <form
                  className="mt-2 flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void saveMealCombo(meal.id)
                  }}
                >
                  <Input value={comboName} onChange={(event) => setComboName(event.target.value)} placeholder="Usual breakfast" aria-label="Combo name" />
                  <button type="submit" className="min-h-12 shrink-0 rounded-2xl bg-ink px-3 text-sm font-semibold text-bg">
                    Save
                  </button>
                </form>
              ) : null}
              <ul>
                {bucket.entries.map((entry) => (
                  <li key={entry.id}>
                    <Link to={entryPath(entry.id)} className="flex min-h-14 items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{entry.name}</span>
                        <span className="block text-sm text-muted">{entryAmountLabel(entry)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-display text-xl leading-none">{formatKcal(entry.nutrients.calories)}</span>
                        <span className="text-xs text-muted">
                          {formatGrams(entry.nutrients.protein)}g P · {formatGrams(entry.nutrients.saturatedFat)}g sat
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>

      <section className="mt-3 rounded-3xl border border-line bg-elev px-4 py-4">
        <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Quick add</h2>
        <div className="mt-3">
          <QuickAddForm onLog={(input) => void logQuick(input)} />
        </div>
        <div className="mt-5">
          <ComboList
            combos={combos}
            foods={foods}
            resolveMeal={() => suggestMeal(new Date().getHours())}
            onLog={(combo) => void logCombo(combo)}
            onSave={(combo) => {
              void putMealCombo(combo).then(() => refresh())
            }}
            onDelete={(id) => {
              void deleteMealCombo(id).then(() => refresh())
            }}
          />
        </div>
      </section>
    </div>
  )
}

function GoalCard({
  to,
  label,
  range,
  value,
  status,
  detail,
  tone,
  alarm = false,
  meter,
}: {
  to: string
  label: string
  range: string
  value: string
  status: string
  detail?: string
  tone: 'protein' | 'sat' | 'over'
  alarm?: boolean
  meter: ReactNode
}) {
  return (
    <Link to={to} aria-label={`${label} by food`} className={cn('block rounded-3xl border px-4 py-4', alarm ? 'border-over/40 bg-over-soft' : 'border-line bg-elev')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">{label}</h2>
        <p className="text-sm text-muted">{range}</p>
      </div>
      <p className={cn('mt-2 font-display text-[3.25rem] leading-none tracking-tight', tone === 'protein' ? 'text-protein' : tone === 'over' ? 'text-over' : 'text-sat')}>
        {value}
        <span className="ml-1 font-sans text-lg font-medium text-muted">g</span>
      </p>
      <p className={cn('mt-1 text-base font-semibold', alarm ? 'text-over' : 'text-ink')}>{status}</p>
      {detail ? <p className="text-sm text-muted">{detail}</p> : null}
      <div className="mt-4">{meter}</div>
    </Link>
  )
}

function MiniStat({
  to,
  label,
  value,
  unit,
  detail,
  warn = false,
  className,
}: {
  to: string
  label: string
  value: string
  unit: string
  detail?: string | null
  warn?: boolean
  className?: string
}) {
  return (
    <Link to={to} aria-label={`${label} by food`} className={cn('block rounded-2xl border border-line bg-elev px-3 py-3', warn && 'border-over/40 bg-over-soft', className)}>
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className={cn('mt-1 font-display text-2xl leading-none', warn && 'text-over')}>
        {value}
        <span className="ml-1 font-sans text-xs font-medium text-muted">{unit}</span>
      </p>
      {detail ? <p className={cn('mt-1 text-xs', warn ? 'text-over' : 'text-muted')}>{detail}</p> : null}
    </Link>
  )
}

function calorieDetail(eaten: number, target: number | null, burned: number | null, addedBurn: boolean): string {
  const parts: string[] = []
  if (burned != null) parts.push(`Burned ${formatKcal(burned)}`)
  if (target == null) parts.push(burned == null ? 'No calorie target' : 'Eaten, no calorie target')
  else {
    const status = ceilingStatus(eaten, target, 0)
    parts.push(status.state === 'over' ? `${formatKcal(status.overBy)} over` : `${formatKcal(status.room)} left`)
    if (addedBurn && burned != null && burned > 0) parts.push('target includes burned calories')
  }
  return parts.join(' · ')
}

function ActivityCard({ activity, onPaste, promptPaste = false }: { activity: DayActivity | null; onPaste: () => void; promptPaste?: boolean }) {
  return (
    <section className="mt-3 rounded-2xl border border-line bg-elev px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Activity</h2>
        {promptPaste ? null : (
          <button type="button" onClick={onPaste} className="min-h-10 text-sm font-semibold text-protein">
            {activity ? 'Update' : 'Paste activity'}
          </button>
        )}
      </div>
      {activity ? (
        <div className="mt-2 text-sm">
          <p>
            {activity.activeKcal != null ? `${formatKcal(activity.activeKcal)} kcal active` : 'No active calories'}
            {activity.restingKcal != null ? ` · ${formatKcal(activity.restingKcal)} resting` : ''}
          </p>
          {activity.steps != null ? <p className="text-muted">{formatNumber(activity.steps, 0)} steps</p> : null}
          {activity.weightKg != null ? (
            <p className="text-muted">
              {formatNumber(activity.weightKg * 2.2046226218, 1)} lb
              <span className="ml-1">({formatNumber(activity.weightKg, 1)} kg)</span>
            </p>
          ) : null}
          {activity.workouts.length > 0 ? (
            <ul className="mt-1 text-muted">
              {activity.workouts.map((workout, index) => (
                <li key={`${workout.type}-${index}`}>
                  {workout.type} · {formatNumber(workout.minutes, workout.minutes % 1 === 0 ? 0 : 1)} min
                  {workout.kcal != null ? ` · ${formatKcal(workout.kcal)} kcal` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        promptPaste ? (
          <button type="button" onClick={onPaste} className="mt-2 min-h-14 w-full rounded-2xl bg-ink px-3 py-2 text-left text-bg">
            <span className="block text-sm font-semibold">Paste today's activity</span>
            <span className="mt-0.5 block text-xs text-bg/70">From the Apple Health shortcut. The clipboard is read only when you tap.</span>
          </button>
        ) : (
          <p className="mt-1 text-sm text-muted">Paste the update from the Apple Health shortcut. It stays on this phone.</p>
        )
      )}
    </section>
  )
}

function useStrengthSessions(date: string): LiftSession[] {
  const { ready, revision } = useStore()
  const [sessions, setSessions] = useState<LiftSession[]>([])
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    getStrengthSessionsByDate(date)
      .then((next) => {
        if (!cancelled) setSessions(next)
      })
      .catch(() => {
        if (!cancelled) setSessions([])
      })
    return () => {
      cancelled = true
    }
  }, [date, ready, revision])
  return sessions
}

function WorkoutCard({ date, sessions }: { date: string; sessions: LiftSession[] }) {
  return (
    <Link to={workoutPath(date)} className="mt-3 block rounded-2xl border border-line bg-elev px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Workouts</h2>
        <span className="text-sm font-semibold text-protein">{sessions.length ? 'Open' : 'Start'}</span>
      </div>
      {sessions.length ? (
        <ul className="mt-2">
          {sessions.map((session) => (
            <li key={session.id} className="font-semibold">
              {sessionSummary(session)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted">Log a strength session. It stays on this phone and does not change calories.</p>
      )}
    </Link>
  )
}

function ceilingDetail(value: number, target: number | null, unit: string, digits = 1): string | null {
  if (target == null) return null
  const status = ceilingStatus(value, target, digits)
  const format = digits === 0 ? formatMg : formatGrams
  return status.state === 'over' ? `${format(status.overBy)} ${unit} over` : `${format(status.room)} ${unit} left`
}

function fiberDetail(value: number, target: number | null): string | null {
  if (target == null) return null
  const status = floorStatus(value, target)
  return status.state === 'met' ? 'Target met' : `${formatGrams(status.remaining)}g to go`
}

function sugarDetail(
  coverage: 'none' | 'partial' | 'full',
  limit: number | null,
  tracked: number,
  weekday: boolean,
): string | null {
  const parts: string[] = []
  if (coverage === 'partial') parts.push('Added sugar used when the label has it')
  if (coverage === 'full') parts.push('Added sugar')
  if (limit != null) {
    const status = ceilingStatus(tracked, limit, 1)
    const limitLabel = weekday ? 'weekday limit' : 'limit'
    parts.push(status.state === 'over' ? `${formatGrams(status.overBy)}g over ${limitLabel}` : `${formatGrams(status.room)}g left of ${limitLabel}`)
  }
  return parts.length ? parts.join(' · ') : null
}

function isOver(value: number, target: number | null, digits = 1): boolean {
  if (target == null) return false
  return ceilingStatus(value, target, digits).state === 'over'
}
