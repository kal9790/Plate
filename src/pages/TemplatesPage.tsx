import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { useStore } from '../context/store'
import { deleteStrengthTemplate, getStrengthTemplates, putStrengthTemplate } from '../lib/db'
import { newId } from '../lib/ids'
import { templateEditPath, templateListPath, workoutPath } from '../lib/routes'
import { todayISO } from '../lib/dates'
import type { LiftGear, LiftTemplate, LiftTemplateExercise } from '../lib/types'

const GEARS: { id: LiftGear; label: string }[] = [
  { id: 'barbell', label: 'Barbell' },
  { id: 'dumbbell', label: 'Dumbbell' },
  { id: 'bodyweight', label: 'Bodyweight' },
  { id: 'machine', label: 'Machine' },
]

export function TemplatesPage() {
  const params = useParams()
  const navigate = useNavigate()
  const { ready } = useStore()
  const [templates, setTemplates] = useState<LiftTemplate[]>([])
  const [draft, setDraft] = useState<LiftTemplate | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    document.title = 'Templates · Plate'
  }, [])

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    getStrengthTemplates()
      .then((next) => {
        if (cancelled) return
        setTemplates(next)
        const current = next.find((item) => item.id === params.id) ?? null
        setDraft(current ? structuredClone(current) : null)
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [params.id, ready])

  async function addTemplate() {
    const template: LiftTemplate = { id: newId(), name: 'New split', sort: templates.length, exercises: [], updatedAt: Date.now() }
    await putStrengthTemplate(template)
    navigate(templateEditPath(template.id))
  }

  async function save() {
    if (!draft) return
    const next = { ...draft, name: draft.name.trim() || 'Workout', updatedAt: Date.now() }
    await putStrengthTemplate(next)
    navigate(templateListPath())
  }

  async function remove() {
    if (!draft) return
    await deleteStrengthTemplate(draft.id)
    navigate(templateListPath())
  }

  if (!params.id) {
    return (
      <div>
        <PageHeader title="Templates" backTo={workoutPath(todayISO())} backLabel="Workout" subtitle="Push, Pull, and Legs are built in. Add your own, then edit or delete any of them. Changes apply the next time you start one." />
        <div className="mt-4 grid gap-3 px-4">
          {!loaded ? <p className="text-sm text-muted">Loading templates…</p> : null}
          {templates.map((template) => (
            <Link key={template.id} to={templateEditPath(template.id)} className="block min-h-16 rounded-3xl border border-line bg-elev px-4 py-3">
              <span className="block text-xl font-semibold">{template.name}</span>
              <span className="text-sm text-muted">{template.exercises.length} exercises</span>
            </Link>
          ))}
          <Button className="w-full" onClick={() => void addTemplate()}>
            New template
          </Button>
        </div>
      </div>
    )
  }

  if (!draft) {
    return (
      <div>
        <PageHeader title="Template" backTo={templateListPath()} backLabel="Templates" />
        <p className="px-4 py-6 text-sm text-muted">{loaded ? 'That template is not on this phone.' : 'Loading template…'}</p>
      </div>
    )
  }

  function updateExercise(id: string, next: LiftTemplateExercise) {
    setDraft((current) => (current ? { ...current, exercises: current.exercises.map((item) => (item.id === id ? next : item)) } : current))
  }

  function move(index: number, direction: -1 | 1) {
    setDraft((current) => {
      if (!current) return current
      const target = index + direction
      if (target < 0 || target >= current.exercises.length) return current
      const exercises = current.exercises.slice()
      const [item] = exercises.splice(index, 1)
      if (!item) return current
      exercises.splice(target, 0, item)
      return { ...current, exercises }
    })
  }

  return (
    <div>
      <PageHeader title="Edit template" backTo={templateListPath()} backLabel="Templates" />
      <div className="mt-4 grid gap-3 px-4">
        <label>
          <span className="text-xs font-semibold tracking-wide text-muted uppercase">Name</span>
          <Input className="mt-1" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <ul className="grid gap-3">
          {draft.exercises.map((exercise, index) => (
            <li key={exercise.id} className="rounded-3xl border border-line bg-elev p-3">
              <Input
                aria-label={`Exercise ${index + 1} name`}
                value={exercise.name}
                onChange={(event) => updateExercise(exercise.id, { ...exercise, name: event.target.value })}
              />
              <div className="mt-2 grid grid-cols-3 gap-2">
                <NumberField label="Sets" value={exercise.sets} onChange={(sets) => updateExercise(exercise.id, { ...exercise, sets })} />
                <NumberField label="Reps from" value={exercise.repMin} onChange={(repMin) => updateExercise(exercise.id, { ...exercise, repMin })} />
                <NumberField label="Reps to" value={exercise.repMax} onChange={(repMax) => updateExercise(exercise.id, { ...exercise, repMax })} />
              </div>
              <select
                aria-label={`${exercise.name} equipment`}
                value={exercise.gear}
                onChange={(event) => updateExercise(exercise.id, { ...exercise, gear: event.target.value as LiftGear })}
                className="mt-2 h-12 w-full rounded-2xl border border-line bg-bg px-3"
              >
                {GEARS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <Button variant="secondary" onClick={() => move(index, -1)} disabled={index === 0}>
                  Up
                </Button>
                <Button variant="secondary" onClick={() => move(index, 1)} disabled={index === draft.exercises.length - 1}>
                  Down
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setDraft({ ...draft, exercises: draft.exercises.filter((item) => item.id !== exercise.id) })}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          onClick={() =>
            setDraft({
              ...draft,
              exercises: [...draft.exercises, { id: newId(), name: 'New exercise', sets: 3, repMin: 8, repMax: 12, gear: 'barbell' }],
            })
          }
        >
          Add exercise
        </Button>
        <Button onClick={() => void save()}>Save template</Button>
        <Button variant="danger" onClick={() => void remove()}>
          Delete template
        </Button>
      </div>
    </div>
  )
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label>
      <span className="text-xs font-semibold text-muted">{label}</span>
      <Input
        inputMode="numeric"
        aria-label={label}
        className="mt-1 h-12 px-2 text-center"
        value={String(value)}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isFinite(next) && next >= 1) onChange(Math.round(next))
          if (event.target.value === '') onChange(1)
        }}
      />
    </label>
  )
}
