import { useState, type FormEvent } from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { quickEntryError, type QuickEntryInput } from '../lib/quickAdd'
import { newId } from '../lib/ids'
import type { Food, LogUnit, Meal, MealCombo, MealComboItem } from '../lib/types'

type QuickFields = Omit<QuickEntryInput, 'date' | 'meal'>

export function QuickAddForm({ onLog }: { onLog: (input: QuickFields) => void }) {
  const [label, setLabel] = useState('')
  const [calories, setCalories] = useState('')
  const [protein, setProtein] = useState('')
  const [saturatedFat, setSaturatedFat] = useState('')
  const [carbs, setCarbs] = useState('')
  const [fiber, setFiber] = useState('')
  const [error, setError] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    const input: QuickFields = {
      label,
      calories: readNumber(calories),
      protein: readNumber(protein),
      saturatedFat: readNumber(saturatedFat),
      carbs: readNumber(carbs),
      fiber: readNumber(fiber),
    }
    const message = quickEntryError(input)
    if (message || valuesInvalid(calories, protein, saturatedFat, carbs, fiber)) {
      setError(message ?? 'Use numbers that are zero or more.')
      return
    }
    setError(null)
    onLog(input)
    setLabel('')
    setCalories('')
    setProtein('')
    setSaturatedFat('')
    setCarbs('')
    setFiber('')
  }

  return (
    <form onSubmit={submit} className="grid gap-2">
      <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Label, optional" aria-label="Quick add label" />
      <div className="grid grid-cols-2 gap-2">
        <NumberBox label="Calories" value={calories} onChange={setCalories} />
        <NumberBox label="Protein g" value={protein} onChange={setProtein} />
        <NumberBox label="Sat fat g" value={saturatedFat} onChange={setSaturatedFat} />
        <NumberBox label="Carbs g" value={carbs} onChange={setCarbs} />
        <NumberBox label="Fiber g" value={fiber} onChange={setFiber} />
      </div>
      {error ? <p className="text-sm text-over">{error}</p> : null}
      <Button type="submit">Log once</Button>
      <p className="text-xs text-muted">This stays in the day only. It is not saved as a food.</p>
    </form>
  )
}

export function ComboList({
  combos,
  foods,
  resolveMeal,
  onLog,
  onSave,
  onDelete,
}: {
  combos: MealCombo[]
  foods: Food[]
  resolveMeal: () => Meal
  onLog: (combo: MealCombo) => void
  onSave: (combo: MealCombo) => void
  onDelete: (id: string) => void
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<MealCombo | null>(null)

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Meal combos</h2>
        <button
          type="button"
          className="min-h-10 text-sm font-semibold text-protein"
          onClick={() =>
            setDraft((current) =>
              current
                ? null
                : { id: newId(), name: '', meal: resolveMeal(), items: [], createdAt: Date.now(), updatedAt: Date.now() },
            )
          }
        >
          {draft ? 'Close' : 'New combo'}
        </button>
      </div>
      {combos.length === 0 && !draft ? (
        <p className="mt-1 text-sm text-muted">Save a named group, like usual breakfast, and log it in one tap.</p>
      ) : null}
      <ul className="mt-1">
        {combos.map((combo) => (
          <li key={combo.id} className="border-b border-line py-2">
            {editing === combo.id ? (
              <ComboEditor
                combo={combo}
                foods={foods}
                onSave={(next) => {
                  onSave(next)
                  setEditing(null)
                }}
                onDelete={() => {
                  onDelete(combo.id)
                  setEditing(null)
                }}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => onLog(combo)} className="min-w-0 flex-1 py-2 text-left">
                  <span className="block truncate font-medium">{combo.name}</span>
                  <span className="block text-sm text-muted">
                    {combo.items.length} food{combo.items.length === 1 ? '' : 's'} · one tap
                  </span>
                </button>
                <button type="button" className="min-h-11 px-2 text-sm font-semibold text-muted" onClick={() => setEditing(combo.id)}>
                  Edit
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {draft ? (
        <div className="mt-3">
          <ComboEditor
            combo={draft}
            foods={foods}
            onSave={(next) => {
              onSave(next)
              setDraft(null)
            }}
            onCancel={() => setDraft(null)}
          />
        </div>
      ) : null}
    </section>
  )
}

function ComboEditor({
  combo,
  foods,
  onSave,
  onDelete,
  onCancel,
}: {
  combo: MealCombo
  foods: Food[]
  onSave: (combo: MealCombo) => void
  onDelete?: () => void
  onCancel: () => void
}) {
  const [name, setName] = useState(combo.name)
  const [items, setItems] = useState<MealComboItem[]>(combo.items)
  const [foodId, setFoodId] = useState(foods[0]?.id ?? '')
  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState<LogUnit>('serving')
  const [error, setError] = useState<string | null>(null)

  function addItem() {
    const food = foods.find((item) => item.id === foodId)
    const amount = Number(quantity)
    if (!food || !Number.isFinite(amount) || amount <= 0) {
      setError('Pick a saved food and a portion.')
      return
    }
    setItems((current) => [...current, { foodId: food.id, name: food.name, quantity: amount, unit }])
    setError(null)
  }

  return (
    <div className="grid gap-2">
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Usual breakfast" aria-label="Combo name" />
      <ul className="grid gap-2">
        {items.map((item, index) => (
          <li key={`${item.foodId}-${index}`} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{item.name}</span>
            <Input
              aria-label={`${item.name} amount`}
              inputMode="decimal"
              className="h-11 w-20 px-2"
              value={String(item.quantity)}
              onChange={(event) => {
                const next = Number(event.target.value)
                setItems((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, quantity: Number.isFinite(next) ? next : entry.quantity } : entry)))
              }}
            />
            <button type="button" className="min-h-11 text-sm font-semibold text-muted" onClick={() => setItems((current) => current.filter((_, entryIndex) => entryIndex !== index))}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      {foods.length > 0 ? (
        <div className="grid grid-cols-[1fr_5rem_auto] gap-2">
          <select aria-label="Food to add" value={foodId} onChange={(event) => setFoodId(event.target.value)} className="h-12 rounded-2xl border border-line bg-bg px-3">
            {foods.map((food) => (
              <option key={food.id} value={food.id}>
                {food.name}
              </option>
            ))}
          </select>
          <Input aria-label="Portion" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          <button type="button" className="min-h-12 rounded-2xl border border-line px-3 text-sm font-semibold" onClick={() => setUnit((current) => (current === 'g' ? 'serving' : 'g'))}>
            {unit}
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted">Log or favorite a food first, then it can go in a combo.</p>
      )}
      <Button variant="secondary" onClick={addItem} disabled={foods.length === 0}>
        Add food
      </Button>
      {error ? <p className="text-sm text-over">{error}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={() => {
            if (!name.trim() || items.length === 0) {
              setError('Name the combo and add at least one food.')
              return
            }
            onSave({ ...combo, name: name.trim(), items, updatedAt: Date.now() })
          }}
        >
          Save combo
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {onDelete ? (
        <Button variant="danger" onClick={onDelete}>
          Delete combo
        </Button>
      ) : null}
    </div>
  )
}

function NumberBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label>
      <span className="text-xs font-semibold text-muted">{label}</span>
      <Input aria-label={label} inputMode="decimal" className="mt-1 h-12" value={value} onChange={(event) => onChange(event.target.value)} placeholder="0" />
    </label>
  )
}

function readNumber(raw: string): number {
  if (raw.trim() === '') return 0
  return Number(raw)
}

function valuesInvalid(...raws: string[]): boolean {
  return raws.some((raw) => raw.trim() !== '' && !Number.isFinite(Number(raw)))
}
