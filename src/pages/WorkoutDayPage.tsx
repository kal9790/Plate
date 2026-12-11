import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { RestTimerCard, type RestTimerHandle } from '../components/RestTimerCard'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { useStore } from '../context/store'
import {
  deleteStrengthSession,
  getStrengthSessions,
  getStrengthSessionsByDate,
  getStrengthTemplates,
  putStrengthSession,
} from '../lib/db'
import { isISODate, todayISO } from '../lib/dates'
import { dayPath, exerciseHistoryPath, templateListPath } from '../lib/routes'
import {
  blankExercise,
  blankSet,
  buildSession,
  copySessionOntoDate,
  deloadSuggestion,
  exerciseHistory,
  findPreviousExercise,
  lastSetLabel,
  latestCopyableSession,
  progressionHint,
  recordMarks,
  repTargetLabel,
} from '../lib/strength'
import type { LiftExercise, LiftGear, LiftSession, LiftSet, LiftTemplate } from '../lib/types'

const GEARS: { id: LiftGear; label: string }[] = [
  { id: 'barbell', label: 'Barbell' },
  { id: 'dumbbell', label: 'Dumbbell' },
  { id: 'bodyweight', label: 'Bodyweight' },
  { id: 'machine', label: 'Machine' },
]

export function WorkoutDayPage() {
  const params = useParams()
  const date = isISODate(params.date) ? params.date : todayISO()
  const { ready } = useStore()
  const [templates, setTemplates] = useState<LiftTemplate[]>([])
  const [history, setHistory] = useState<LiftSession[]>([])
  const [sessions, setSessions] = useState<LiftSession[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const restTimer = useRef<RestTimerHandle>(null)

  useEffect(() => {
    document.title = 'Workout · Plate'
  }, [])

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    Promise.all([getStrengthTemplates(), getStrengthSessions(), getStrengthSessionsByDate(date)])
      .then(([nextTemplates, all, day]) => {
        if (cancelled) return
        setTemplates(nextTemplates)
        setHistory(all)
        setSessions(day)
        setActiveId(day[0]?.id ?? null)
        setPicking(day.length === 0)
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [date, ready])

  const active = sessions.find((session) => session.id === activeId) ?? null

  async function start(template: LiftTemplate | null) {
    const session = buildSession(template, date, history)
    await putStrengthSession(session)
    setHistory((current) => [...current, session])
    setSessions((current) => [...current, session])
    setActiveId(session.id)
    setPicking(false)
  }

  async function copyLast() {
    const source = latestCopyableSession(history, date)
    if (!source) return
    const session = copySessionOntoDate(source, date)
    await putStrengthSession(session)
    setHistory((current) => [...current, session])
    setSessions((current) => [...current, session])
    setActiveId(session.id)
    setPicking(false)
  }

  function save(next: LiftSession) {
    const stamped = { ...next, updatedAt: Date.now() }
    setSessions((current) => current.map((session) => (session.id === stamped.id ? stamped : session)))
    setHistory((current) => current.map((session) => (session.id === stamped.id ? stamped : session)))
    void putStrengthSession(stamped)
  }

  async function remove(session: LiftSession) {
    await deleteStrengthSession(session.id)
    const remaining = sessions.filter((item) => item.id !== session.id)
    setSessions(remaining)
    setHistory((current) => current.filter((item) => item.id !== session.id))
    setActiveId(remaining[0]?.id ?? null)
    setPicking(remaining.length === 0)
  }

  return (
    <div>
      <PageHeader title="Workout" backTo={dayPath(date)} backLabel="Today" subtitle="Strength stays on this phone. It does not change calories." />
      <div className="mt-4 px-4">
        <Link to={templateListPath()} className="inline-flex min-h-11 items-center text-sm font-semibold text-protein">
          Edit templates
        </Link>
      </div>
      {!loaded ? <p className="px-4 py-6 text-sm text-muted">Loading workouts…</p> : null}
      {loaded && !picking && active ? (
        <div className="mt-4 px-4">
          <RestTimerCard ref={restTimer} />
        </div>
      ) : null}
      {loaded && picking ? (
        <TemplatePicker
          templates={templates}
          canCopy={latestCopyableSession(history, date) != null}
          onStart={(template) => void start(template)}
          onCopyLast={() => void copyLast()}
        />
      ) : null}
      {loaded && !picking && sessions.length > 1 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto px-4">
          {sessions.map((session) => (
            <button
              key={session.id}
              type="button"
              onClick={() => setActiveId(session.id)}
              className={`min-h-12 shrink-0 rounded-2xl px-4 font-semibold ${session.id === active?.id ? 'bg-ink text-bg' : 'border border-line bg-elev'}`}
            >
              {session.name}
            </button>
          ))}
          <button type="button" onClick={() => setPicking(true)} className="min-h-12 shrink-0 rounded-2xl border border-line px-4 font-semibold">
            Add
          </button>
        </div>
      ) : null}
      {loaded && active && !picking ? (
        <SessionEditor
          session={active}
          history={history}
          onChange={save}
          onDelete={() => void remove(active)}
          onAddAnother={() => setPicking(true)}
          onSetDone={() => restTimer.current?.begin()}
        />
      ) : null}
    </div>
  )
}

function TemplatePicker({
  templates,
  canCopy,
  onStart,
  onCopyLast,
}: {
  templates: LiftTemplate[]
  canCopy: boolean
  onStart: (template: LiftTemplate | null) => void
  onCopyLast: () => void
}) {
  return (
    <div className="mt-4 grid gap-3 px-4">
      {templates.length === 0 ? <p className="text-sm text-muted">No templates yet. Edit templates to add one.</p> : null}
      {canCopy ? (
        <Button variant="secondary" className="w-full" onClick={onCopyLast}>
          Copy last session
        </Button>
      ) : null}
      {templates.map((template) => (
        <button
          key={template.id}
          type="button"
          onClick={() => onStart(template)}
          className="min-h-16 rounded-3xl border border-line bg-elev px-4 py-3 text-left"
        >
          <span className="block text-xl font-semibold">{template.name}</span>
          <span className="text-sm text-muted">{template.exercises.length} exercises</span>
        </button>
      ))}
      <Button variant="secondary" className="w-full" onClick={() => onStart(null)}>
        Empty workout
      </Button>
    </div>
  )
}

function SessionEditor({
  session,
  history,
  onChange,
  onDelete,
  onAddAnother,
  onSetDone,
}: {
  session: LiftSession
  history: LiftSession[]
  onChange: (session: LiftSession) => void
  onDelete: () => void
  onAddAnother: () => void
  onSetDone: () => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [gear, setGear] = useState<LiftGear>('barbell')

  function patchExercise(exerciseId: string, next: LiftExercise) {
    onChange({ ...session, exercises: session.exercises.map((item) => (item.id === exerciseId ? next : item)) })
  }

  return (
    <div className="mt-4 px-4">
      <label className="block">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">Name</span>
        <Input className="mt-1" value={session.name} onChange={(event) => onChange({ ...session, name: event.target.value })} />
      </label>
      <label className="mt-3 block">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">Notes</span>
        <textarea
          value={session.notes}
          onChange={(event) => onChange({ ...session, notes: event.target.value })}
          rows={2}
          className="mt-1 w-full rounded-2xl border border-line bg-elev px-4 py-3 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-protein"
        />
      </label>
      <ul className="mt-4 grid gap-4">
        {session.exercises.map((exercise) => {
          const previous = findPreviousExercise(history, exercise.name, { date: session.date, id: session.id })
          const marks = recordMarks(history, exercise.name, exercise.sets, session.id)
          const stall = deloadSuggestion(exerciseHistory(history.filter((item) => item.id !== session.id), exercise.name))
          return (
            <li key={exercise.id} className="rounded-3xl border border-line bg-elev p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link to={exerciseHistoryPath(exercise.name)} className="text-lg font-semibold">
                    {exercise.name}
                  </Link>
                  <p className="text-sm text-muted">{repTargetLabel(exercise.setsTarget, exercise.repMin, exercise.repMax)}</p>
                  {previous ? <p className="text-sm text-muted">{lastSetLabel(previous.sets)}</p> : null}
                  {previous && progressionHint(exercise, previous.sets) ? (
                    <p className="text-sm font-semibold text-protein">{progressionHint(exercise, previous.sets)}</p>
                  ) : null}
                  {marks.weight || marks.e1rm ? (
                    <p className="mt-1 flex flex-wrap gap-1">
                      {marks.weight ? <span className="rounded-full bg-protein-soft px-2 py-0.5 text-xs font-semibold text-protein">PR weight</span> : null}
                      {marks.e1rm ? <span className="rounded-full bg-protein-soft px-2 py-0.5 text-xs font-semibold text-protein">PR e1RM</span> : null}
                    </p>
                  ) : null}
                  {stall ? (
                    <p className="mt-1 text-sm font-semibold text-sat">
                      No new best in {stall.sessions} sessions. Try about {stall.toLb % 1 === 0 ? stall.toLb : stall.toLb.toFixed(1)} lb.
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="min-h-10 text-sm font-semibold text-muted"
                  onClick={() => onChange({ ...session, exercises: session.exercises.filter((item) => item.id !== exercise.id) })}
                >
                  Remove
                </button>
              </div>
              <ul className="mt-3 grid gap-2">
                {exercise.sets.map((set, index) => (
                  <SetRow
                    key={set.id}
                    index={index}
                    set={set}
                    onChange={(next) => {
                      if (!set.done && next.done) onSetDone()
                      patchExercise(exercise.id, { ...exercise, sets: exercise.sets.map((item) => (item.id === set.id ? next : item)) })
                    }}
                    onRemove={() => patchExercise(exercise.id, { ...exercise, sets: exercise.sets.filter((item) => item.id !== set.id) })}
                  />
                ))}
              </ul>
              <Button
                variant="secondary"
                className="mt-3 w-full"
                onClick={() => patchExercise(exercise.id, { ...exercise, sets: [...exercise.sets, blankSet(exercise.sets.at(-1))] })}
              >
                Add set
              </Button>
            </li>
          )
        })}
      </ul>
      {adding ? (
        <form
          className="mt-4 grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name.trim()) return
            const created = blankExercise(name, gear)
            onChange({ ...session, exercises: [...session.exercises, created] })
            setName('')
            setAdding(false)
          }}
        >
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Exercise name" aria-label="Exercise name" />
          <select
            value={gear}
            onChange={(event) => setGear(event.target.value as LiftGear)}
            aria-label="Equipment"
            className="h-12 rounded-2xl border border-line bg-elev px-4"
          >
            {GEARS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <Button type="submit">Add exercise</Button>
        </form>
      ) : (
        <Button variant="secondary" className="mt-4 w-full" onClick={() => setAdding(true)}>
          Add exercise
        </Button>
      )}
      <Button variant="secondary" className="mt-3 w-full" onClick={onAddAnother}>
        Start another workout
      </Button>
      {confirmDelete ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Keep
          </Button>
          <Button variant="danger" onClick={onDelete}>
            Delete workout
          </Button>
        </div>
      ) : (
        <Button variant="danger" className="mt-3 w-full" onClick={() => setConfirmDelete(true)}>
          Delete workout
        </Button>
      )}
    </div>
  )
}

function SetRow({
  index,
  set,
  onChange,
  onRemove,
}: {
  index: number
  set: LiftSet
  onChange: (set: LiftSet) => void
  onRemove: () => void
}) {
  const [weightText, setWeightText] = useState(showNumber(set.weightLb))
  const [repsText, setRepsText] = useState(showNumber(set.reps))
  return (
    <li className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2">
      <span className="w-6 text-sm font-semibold text-muted">{index + 1}</span>
      <Input
        inputMode="decimal"
        aria-label={`Set ${index + 1} weight in pounds`}
        value={weightText}
        placeholder="lb"
        className="h-14 px-3 text-lg"
        onChange={(event) => {
          setWeightText(event.target.value)
          onChange({ ...set, weightLb: readNumber(event.target.value) })
        }}
      />
      <Input
        inputMode="decimal"
        aria-label={`Set ${index + 1} reps`}
        value={repsText}
        placeholder="reps"
        className="h-14 px-3 text-lg"
        onChange={(event) => {
          setRepsText(event.target.value)
          onChange({ ...set, reps: readNumber(event.target.value) })
        }}
      />
      <button
        type="button"
        aria-label={set.done ? `Set ${index + 1} done` : `Mark set ${index + 1} done`}
        aria-pressed={set.done}
        onClick={() => onChange({ ...set, done: !set.done })}
        className={`grid size-14 place-items-center rounded-2xl text-xl font-semibold ${set.done ? 'bg-protein text-bg' : 'border border-line bg-bg'}`}
      >
        {set.done ? '✓' : ''}
      </button>
      <button type="button" onClick={onRemove} className="col-span-4 min-h-10 text-left text-sm font-semibold text-muted">
        Remove set {index + 1}
      </button>
    </li>
  )
}

function showNumber(value: number | null): string {
  return value == null ? '' : String(value)
}

function readNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed === '.' || trimmed === '-') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}
