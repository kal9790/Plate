import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { ConfirmDialog } from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { useStore } from '../context/store'
import { isISODate } from '../lib/dates'
import { newId } from '../lib/ids'
import { isMeal } from '../lib/meals'
import { deriveBases, emptyNutrients } from '../lib/nutrients'
import { foodPath } from '../lib/routes'
import { cn } from '../lib/utils'
import type { Food, Nutrients } from '../lib/types'

const FIELDS: { key: keyof Nutrients; label: string; unit: string; optional?: boolean }[] = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
  { key: 'saturatedFat', label: 'Saturated fat', unit: 'g' },
  { key: 'fiber', label: 'Fiber', unit: 'g' },
  { key: 'sugar', label: 'Sugar', unit: 'g' },
  { key: 'addedSugar', label: 'Added sugar', unit: 'g', optional: true },
  { key: 'sodium', label: 'Sodium', unit: 'mg' },
]

function nutrientStrings(nutrients: Nutrients | null): Record<keyof Nutrients, string> {
  const blank = emptyNutrients()
  const source = nutrients ?? blank
  return {
    calories: nutrients ? String(source.calories) : '',
    protein: nutrients ? String(source.protein) : '',
    carbs: nutrients ? String(source.carbs) : '',
    fat: nutrients ? String(source.fat) : '',
    saturatedFat: nutrients ? String(source.saturatedFat) : '',
    fiber: nutrients ? String(source.fiber) : '',
    sugar: nutrients ? String(source.sugar) : '',
    addedSugar: source.addedSugar == null ? '' : String(source.addedSugar),
    sodium: nutrients ? String(source.sodium) : '',
  }
}

export function FoodFormPage() {
  const params = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const { foods, stagedFood, persistFood, removeFood, showToast } = useStore()
  const stored = params.id ? foods.find((food) => food.id === params.id) : undefined
  const existing = stored ?? (params.id && stagedFood?.id === params.id ? stagedFood : undefined)
  const date = isISODate(params.date) ? params.date : null
  const meal = isMeal(params.meal) ? params.meal : null
  const [draftId] = useState(() => existing?.id ?? newId())
  const initialBasis = existing?.per100g ? 'per100g' : existing?.perServing ? 'perServing' : 'per100g'
  const initialNutrients = existing?.per100g ?? existing?.perServing ?? null
  const [name, setName] = useState(existing?.name ?? '')
  const [brand, setBrand] = useState(existing?.brand ?? '')
  const [barcode, setBarcode] = useState(existing?.barcode ?? search.get('barcode') ?? '')
  const [servingLabel, setServingLabel] = useState(existing?.servingLabel ?? 'serving')
  const [servingGrams, setServingGrams] = useState(existing?.servingGrams ? String(existing.servingGrams) : '')
  const [mode, setMode] = useState<'per100g' | 'perServing'>(initialBasis)
  const [values, setValues] = useState(() => nutrientStrings(initialNutrients))
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)

  const title = useMemo(() => (existing ? 'Edit food' : 'New food'), [existing])

  if (!date || !meal) {
    return (
      <div className="px-4">
        <PageHeader title="Food" backTo="/" />
      </div>
    )
  }

  const backTo = existing ? foodPath(existing.id, date, meal) : `/add/${date}/${meal}`

  async function save() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Give the food a name.')
      return
    }
    let grams: number | null = null
    if (servingGrams.trim()) {
      grams = Number(servingGrams)
      if (!Number.isFinite(grams) || grams <= 0) {
        setError('Serving weight needs to be a number of grams.')
        return
      }
    }
    const nutrients = emptyNutrients()
    for (const field of FIELDS) {
      const raw = values[field.key].trim()
      if (raw === '') {
        if (field.key === 'addedSugar') nutrients.addedSugar = null
        continue
      }
      const parsed = Number(raw)
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError(`${field.label} needs to be a number, or blank.`)
        return
      }
      if (field.key === 'addedSugar') nutrients.addedSugar = parsed
      else nutrients[field.key] = parsed
    }
    const bases = deriveBases(mode, nutrients, grams)
    const now = Date.now()
    const food: Food = {
      id: existing?.id ?? draftId,
      name: trimmed,
      brand: brand.trim(),
      barcode: barcode.trim() || null,
      source: existing?.source ?? 'custom',
      externalId: existing?.externalId ?? null,
      sourceKey: existing?.sourceKey ?? `custom:${existing?.id ?? draftId}`,
      per100g: bases.per100g,
      perServing: bases.perServing,
      servingGrams: grams,
      servingLabel: servingLabel.trim() || 'serving',
      favorite: existing?.favorite ?? false,
      lastUsedAt: existing?.lastUsedAt ?? null,
      lastQuantity: existing?.lastQuantity ?? null,
      lastUnit: existing?.lastUnit ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    if (!date || !meal) return
    setSaving(true)
    await persistFood(food)
    showToast({ message: existing ? 'Food updated' : 'Food saved on this phone' })
    navigate(foodPath(food.id, date, meal))
  }

  async function remove() {
    if (!existing) return
    await removeFood(existing.id)
    showToast({ message: 'Food removed. Past log entries stay.' })
    navigate(`/add/${date}/${meal}`)
  }

  return (
    <div className="px-4 pb-8">
      <PageHeader
        title={title}
        backTo={backTo}
        subtitle={existing ? 'Changes apply the next time you log it. Past entries stay as they were.' : 'Use the numbers on the label.'}
      />
      <div className="mt-4 grid gap-4">
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Brand">
          <Input value={brand} onChange={(event) => setBrand(event.target.value)} />
        </Field>
        <Field label="Barcode">
          <Input inputMode="numeric" value={barcode} onChange={(event) => setBarcode(event.target.value)} autoCapitalize="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Serving name">
            <Input value={servingLabel} onChange={(event) => setServingLabel(event.target.value)} placeholder="bar, cup, slice" />
          </Field>
          <Field label="Serving grams">
            <Input inputMode="decimal" value={servingGrams} onChange={(event) => setServingGrams(event.target.value)} placeholder="Optional" />
          </Field>
        </div>
        <div>
          <p className="text-sm font-medium">Nutrition entered as</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={mode === 'per100g'} onClick={() => setMode('per100g')} className={cn('h-12 rounded-2xl border text-sm font-semibold', mode === 'per100g' ? 'border-ink bg-ink text-bg' : 'border-line bg-elev')}>
              Per 100 g
            </button>
            <button type="button" aria-pressed={mode === 'perServing'} onClick={() => setMode('perServing')} className={cn('h-12 rounded-2xl border text-sm font-semibold', mode === 'perServing' ? 'border-ink bg-ink text-bg' : 'border-line bg-elev')}>
              Per serving
            </button>
          </div>
        </div>
        {FIELDS.map((field) => (
          <Field key={field.key} label={`${field.label} (${field.unit})`} hint={field.optional ? 'Leave blank if the label does not list it.' : undefined}>
            <Input
              inputMode="decimal"
              value={values[field.key]}
              onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
            />
          </Field>
        ))}
      </div>
      {error ? <p className="mt-4 text-sm text-over" role="alert">{error}</p> : null}
      <Button className="mt-5 w-full" size="lg" disabled={saving} onClick={() => void save()}>
        Save food
      </Button>
      {stored ? (
        <Button variant="danger" className="mt-2 w-full" onClick={() => setConfirmDelete(true)}>
          Delete food
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this food?"
        body="It leaves search and favorites. Meals you already logged keep their numbers."
        confirmLabel="Delete"
        tone="danger"
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <Label>{label}</Label>
      <div className="mt-1">{children}</div>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </label>
  )
}
