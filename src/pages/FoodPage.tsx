import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { QuantityField } from '../components/QuantityField'
import { Button } from '../components/ui/button'
import { IconStar } from '../components/icons'
import { useStore } from '../context/store'
import { isISODate } from '../lib/dates'
import { formatGrams, formatKcal, formatMg, quantityLabel } from '../lib/format'
import { defaultLogAmount, sourceLabel } from '../lib/foods'
import { isMeal, MEALS, mealLabel } from '../lib/meals'
import { canLogAsServing, canLogInGrams, convertQuantity, nutrientsForQuantity } from '../lib/nutrients'
import { addPath, dayPath, editFoodPath } from '../lib/routes'
import type { LogUnit, Meal, Nutrients } from '../lib/types'

export function FoodPage() {
  const params = useParams()
  const navigate = useNavigate()
  const { foods, stagedFood, logFood, persistFood, showToast, removeEntry, removeFood, restoreFood } = useStore()
  const stored = foods.find((item) => item.id === params.id)
  const food = stored ?? (stagedFood?.id === params.id ? stagedFood : undefined)
  const date = isISODate(params.date) ? params.date : null
  const meal: Meal | null = isMeal(params.meal) ? params.meal : null
  const initial = food ? defaultLogAmount(food) : null
  const [unit, setUnit] = useState<LogUnit>(initial?.unit ?? 'g')
  const [quantity, setQuantity] = useState(initial?.quantity ?? 100)
  const [chosenMeal, setChosenMeal] = useState<Meal>(meal ?? 'breakfast')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!food) return
    document.title = `${food.name} · Plate`
    const amount = defaultLogAmount(food)
    if (amount) {
      setUnit(amount.unit)
      setQuantity(amount.quantity)
    }
  }, [food?.id])

  useEffect(() => {
    if (meal) setChosenMeal(meal)
  }, [meal])

  if (!food || !date || !meal) {
    return (
      <div className="px-4">
        <PageHeader title="Food missing" backTo="/" />
        <p className="mt-4 text-sm text-muted">That food is not on this phone.</p>
      </div>
    )
  }

  const gramsOk = canLogInGrams(food)
  const servingOk = canLogAsServing(food)
  const preview = nutrientsForQuantity(food, quantity, unit)
  const backTo = addPath(date, chosenMeal)

  function changeUnit(next: LogUnit) {
    const converted = convertQuantity(food!, quantity, unit, next)
    setUnit(next)
    if (converted != null) setQuantity(Math.round(converted * 100) / 100)
    else setQuantity(next === 'g' ? 100 : 1)
  }

  async function add() {
    if (!food || !date || !preview || quantity <= 0) return
    setSaving(true)
    try {
      const alreadySaved = Boolean(stored)
      const { entry, previous } = await logFood(food, { date, meal: chosenMeal, quantity, unit })
      showToast({
        message: `Added ${food.name} to ${mealLabel(chosenMeal)}`,
        undo: () => {
          void removeEntry(entry.id).then(() => (alreadySaved ? restoreFood(previous) : removeFood(food.id)))
        },
      })
      navigate(dayPath(date))
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : 'Could not log that food.' })
      setSaving(false)
    }
  }

  async function toggleFavorite() {
    await persistFood({ ...food!, favorite: !food!.favorite, updatedAt: Date.now() })
  }

  return (
    <div className="px-4 pb-4">
      <PageHeader title={food.name} backTo={backTo} backLabel="Log" subtitle={[food.brand, sourceLabel(food)].filter(Boolean).join(' · ')} />
      <div className="mt-3 flex items-center justify-between gap-3">
        {food.barcode ? <p className="text-sm text-muted">Barcode {food.barcode}</p> : <span />}
        <button type="button" onClick={() => void toggleFavorite()} className="inline-flex h-11 items-center gap-2 text-sm font-semibold" aria-pressed={food.favorite}>
          <IconStar className="size-5 text-sat" filled={food.favorite} />
          {food.favorite ? 'Favorited' : 'Favorite'}
        </button>
      </div>
      {!gramsOk && !servingOk ? (
        <div className="mt-4 rounded-2xl border border-line bg-elev p-4">
          <p className="font-medium">No nutrition data yet</p>
          <p className="mt-1 text-sm text-muted">Add the numbers from the label, then you can log it.</p>
          <Button asChild className="mt-3">
            <Link to={editFoodPath(food.id, date, chosenMeal)}>Edit food</Link>
          </Button>
        </div>
      ) : (
        <>
          <NutrientTable per100g={food.per100g} perServing={food.perServing} servingLabel={food.servingLabel} />
          <h2 className="mt-6 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Meal</h2>
          <div className="mt-2 grid grid-cols-4 gap-1 rounded-2xl bg-line/70 p-1">
            {MEALS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={chosenMeal === item.id}
                onClick={() => setChosenMeal(item.id)}
                className={chosenMeal === item.id ? 'h-10 rounded-xl bg-ink px-1 text-[13px] font-semibold text-bg' : 'h-10 rounded-xl px-1 text-[13px] font-semibold text-muted'}
              >
                {item.label}
              </button>
            ))}
          </div>
          <h2 className="mt-5 text-xs font-semibold tracking-[0.14em] text-muted uppercase">Amount</h2>
          <div className="mt-2">
            <QuantityField
              quantity={quantity}
              unit={unit}
              servingLabel={food.servingLabel}
              gramsAvailable={gramsOk}
              servingAvailable={servingOk}
              onQuantity={setQuantity}
              onUnit={changeUnit}
            />
          </div>
          <div className="mt-4 rounded-2xl border border-line bg-elev px-4 py-3">
            <p className="text-sm text-muted">{quantityLabel(quantity, unit, food.servingLabel)}</p>
            {preview ? <Preview nutrients={preview} /> : <p className="mt-1 text-sm">Enter an amount.</p>}
          </div>
          <Button className="mt-4 w-full" size="lg" disabled={saving || !preview || quantity <= 0} onClick={() => void add()}>
            Add to {mealLabel(chosenMeal)}
          </Button>
        </>
      )}
      <Button asChild variant="secondary" className="mt-2 w-full">
        <Link to={editFoodPath(food.id, date, chosenMeal)}>Edit food</Link>
      </Button>
    </div>
  )
}

function NutrientTable({
  per100g,
  perServing,
  servingLabel,
}: {
  per100g: Nutrients | null
  perServing: Nutrients | null
  servingLabel: string
}) {
  const rows = [
    ['Calories', 'kcal', (n: Nutrients) => formatKcal(n.calories)],
    ['Protein', 'g', (n: Nutrients) => formatGrams(n.protein)],
    ['Carbs', 'g', (n: Nutrients) => formatGrams(n.carbs)],
    ['Fat', 'g', (n: Nutrients) => formatGrams(n.fat)],
    ['Sat fat', 'g', (n: Nutrients) => formatGrams(n.saturatedFat)],
    ['Fiber', 'g', (n: Nutrients) => formatGrams(n.fiber)],
    ['Sugar', 'g', (n: Nutrients) => formatGrams(n.sugar)],
    ['Added sugar', 'g', (n: Nutrients) => (n.addedSugar == null ? '—' : formatGrams(n.addedSugar))],
    ['Sodium', 'mg', (n: Nutrients) => formatMg(n.sodium)],
  ] as const
  if (!per100g && !perServing) return null
  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-line">
      <div className="grid grid-cols-[1.2fr_1fr_1fr] bg-elev px-3 py-2 text-xs font-semibold tracking-wide text-muted uppercase">
        <span>Per</span>
        <span>{per100g ? '100 g' : ''}</span>
        <span>{perServing ? servingLabel || 'serving' : ''}</span>
      </div>
      {rows.map(([label, , format]) => (
        <div key={label} className="grid grid-cols-[1.2fr_1fr_1fr] border-t border-line px-3 py-2 text-sm">
          <span>{label}</span>
          <span>{per100g ? format(per100g) : ''}</span>
          <span>{perServing ? format(perServing) : ''}</span>
        </div>
      ))}
    </div>
  )
}

function Preview({ nutrients }: { nutrients: Nutrients }) {
  return (
    <p className="mt-1 text-sm">
      {formatKcal(nutrients.calories)} kcal · {formatGrams(nutrients.protein)}g protein · {formatGrams(nutrients.saturatedFat)}g sat fat
    </p>
  )
}
