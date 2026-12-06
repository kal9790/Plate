import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { QuantityField } from '../components/QuantityField'
import { Button } from '../components/ui/button'
import { ConfirmDialog } from '../components/ui/dialog'
import { useStore } from '../context/store'
import { deleteEntry, getEntry, putEntry } from '../lib/db'
import { dayPath } from '../lib/routes'
import { entryAmountLabel, formatGrams, formatKcal } from '../lib/format'
import { MEALS, mealLabel } from '../lib/meals'
import { canLogAsServing, canLogInGrams, convertQuantity, nutrientsForQuantity, rescaleEntry } from '../lib/nutrients'
import type { LogEntry, LogUnit, Meal } from '../lib/types'

export function EntryPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { foods, refresh, showToast } = useStore()
  const [entry, setEntry] = useState<LogEntry | null>(null)
  const [missing, setMissing] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [unit, setUnit] = useState<LogUnit>('serving')
  const [meal, setMeal] = useState<Meal>('breakfast')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    getEntry(id).then((found) => {
      if (cancelled) return
      if (!found) {
        setMissing(true)
        return
      }
      setEntry(found)
      setQuantity(found.quantity)
      setUnit(found.unit)
      setMeal(found.meal)
      document.title = `${found.name} · Plate`
    })
    return () => {
      cancelled = true
    }
  }, [id])

  if (missing || !id) {
    return (
      <div className="px-4">
        <PageHeader title="Entry missing" backTo="/" />
      </div>
    )
  }
  if (!entry) return <p className="px-4 text-sm text-muted">Loading…</p>

  const food = foods.find((item) => item.id === entry.foodId) ?? null
  const gramsOk = food ? canLogInGrams(food) : entry.unit === 'g'
  const servingOk = food ? canLogAsServing(food) : entry.unit === 'serving'
  const preview = food
    ? nutrientsForQuantity(food, quantity, unit)
    : unit === entry.unit
      ? rescaleEntry(entry, quantity)
      : null

  function changeUnit(next: LogUnit) {
    if (!food) return
    const converted = convertQuantity(food, quantity, unit, next)
    setUnit(next)
    if (converted != null) setQuantity(Math.round(converted * 100) / 100)
  }

  async function save() {
    if (!entry || !preview || quantity <= 0) return
    await putEntry({
      ...entry,
      meal,
      quantity,
      unit,
      nutrients: preview,
      gramsPerServing: food?.servingGrams ?? entry.gramsPerServing,
      servingLabel: food?.servingLabel ?? entry.servingLabel,
      updatedAt: Date.now(),
    })
    refresh()
    showToast({ message: 'Entry updated' })
    navigate(dayPath(entry.date))
  }

  async function remove() {
    if (!entry) return
    await deleteEntry(entry.id)
    refresh()
    showToast({ message: 'Entry deleted' })
    navigate(dayPath(entry.date))
  }

  return (
    <div className="px-4 pb-6">
      <PageHeader title={entry.name} backTo={dayPath(entry.date)} subtitle={entry.brand || entryAmountLabel(entry)} />
      {!food ? <p className="mt-3 text-sm text-muted">The saved food was deleted. You can change the amount, not the unit.</p> : null}
      <h2 className="mt-5 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Meal</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {MEALS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={meal === item.id}
            onClick={() => setMeal(item.id)}
            className={meal === item.id ? 'h-12 rounded-2xl bg-ink text-sm font-semibold text-bg' : 'h-12 rounded-2xl border border-line bg-elev text-sm font-semibold'}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-5">
        <QuantityField
          quantity={quantity}
          unit={unit}
          servingLabel={food?.servingLabel ?? entry.servingLabel}
          gramsAvailable={gramsOk}
          servingAvailable={servingOk}
          onQuantity={setQuantity}
          onUnit={changeUnit}
        />
      </div>
      {preview ? (
        <p className="mt-4 text-sm text-muted">
          {formatKcal(preview.calories)} kcal · {formatGrams(preview.protein)}g protein · {formatGrams(preview.saturatedFat)}g sat fat
        </p>
      ) : (
        <p className="mt-4 text-sm text-muted">That unit is not available for this entry.</p>
      )}
      <Button className="mt-5 w-full" size="lg" disabled={!preview || quantity <= 0} onClick={() => void save()}>
        Save {mealLabel(meal)}
      </Button>
      <Button variant="danger" className="mt-2 w-full" onClick={() => setConfirmDelete(true)}>
        Delete entry
      </Button>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this entry?"
        body="It comes off this day. The food stays in your saved list."
        confirmLabel="Delete"
        tone="danger"
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
