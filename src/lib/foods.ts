import { newId } from './ids'
import { isQuickFoodId } from './quickAdd'
import { canLogAsServing, canLogInGrams, nutrientsForQuantity } from './nutrients'
import { barcodeVariants } from './barcode'
import type { Food, LogEntry, LogUnit, Meal, Nutrients } from './types'

export function searchSavedFoods(foods: Food[], query: string): Food[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const tokens = q.split(/\s+/).filter(Boolean)
  return foods
    .map((food) => {
      const hay = `${food.name} ${food.brand} ${food.barcode ?? ''}`.toLowerCase()
      if (!tokens.every((token) => hay.includes(token))) return null
      let score = tokens.length * 2
      if (food.name.toLowerCase().startsWith(q)) score += 4
      if (food.favorite) score += 1
      if (food.lastUsedAt) score += 1
      return { food, score }
    })
    .filter((item): item is { food: Food; score: number } => item !== null)
    .sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name))
    .map((item) => item.food)
}

export function favoriteFoods(foods: Food[]): Food[] {
  return foods.filter((food) => food.favorite).sort((a, b) => a.name.localeCompare(b.name))
}

export function recentFoods(foods: Food[], limit = 8): Food[] {
  return foods
    .filter((food) => food.lastUsedAt != null)
    .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
    .slice(0, limit)
}

export function findSavedMatch(foods: Food[], draft: Food): Food | undefined {
  if (draft.barcode) {
    const variants = new Set(barcodeVariants(draft.barcode))
    const byBarcode = foods.find((food) => food.barcode != null && variants.has(food.barcode))
    if (byBarcode) return byBarcode
  }
  if (draft.source !== 'custom') {
    return foods.find((food) => food.sourceKey === draft.sourceKey)
  }
  return undefined
}

/** Saved foods open in place. A search hit that is not saved yet is only staged until it is logged or favorited. */
export function foodOpenPlan(foods: Food[], draft: Food): { food: Food; saved: boolean } {
  const existing = findSavedMatch(foods, draft) ?? foods.find((food) => food.id === draft.id)
  if (existing) return { food: existing, saved: true }
  return { food: draft, saved: false }
}

export function defaultLogAmount(food: Food): { quantity: number; unit: LogUnit } | null {
  if (food.lastUnit && food.lastQuantity && food.lastQuantity > 0) {
    if (nutrientsForQuantity(food, food.lastQuantity, food.lastUnit)) {
      return { quantity: food.lastQuantity, unit: food.lastUnit }
    }
  }
  if (canLogAsServing(food) && nutrientsForQuantity(food, 1, 'serving')) {
    return { quantity: 1, unit: 'serving' }
  }
  if (canLogInGrams(food) && nutrientsForQuantity(food, 100, 'g')) {
    return { quantity: 100, unit: 'g' }
  }
  return null
}

export function buildEntry(
  food: Food,
  input: { date: string; meal: Meal; quantity: number; unit: LogUnit },
  now = Date.now(),
): LogEntry | null {
  const nutrients = nutrientsForQuantity(food, input.quantity, input.unit)
  if (!nutrients) return null
  return {
    id: newId(),
    date: input.date,
    meal: input.meal,
    foodId: food.id,
    name: food.name,
    brand: food.brand,
    quantity: input.quantity,
    unit: input.unit,
    servingLabel: food.servingLabel || 'serving',
    gramsPerServing: food.servingGrams,
    nutrients,
    createdAt: now,
    updatedAt: now,
  }
}

export function foodsWithRememberedPortions(foods: Food[], entries: LogEntry[], now = Date.now()): Food[] {
  const next = new Map(foods.map((food) => [food.id, food]))
  const ordered = [...entries].sort((a, b) => a.createdAt - b.createdAt)
  for (const entry of ordered) {
    if (!entry.foodId || isQuickFoodId(entry.foodId)) continue
    const food = next.get(entry.foodId)
    if (!food) continue
    next.set(food.id, touchFood(food, entry.quantity, entry.unit, now))
  }
  return [...next.values()]
}

export function touchFood(food: Food, quantity: number, unit: LogUnit, now = Date.now()): Food {
  return {
    ...food,
    lastUsedAt: now,
    lastQuantity: quantity,
    lastUnit: unit,
    updatedAt: now,
  }
}

export function foodSubtitle(food: Food): string {
  if (food.per100g) return basisSubtitle(food.per100g, 'per 100 g')
  if (food.perServing) return basisSubtitle(food.perServing, `per ${food.servingLabel || 'serving'}`)
  return 'No nutrition yet'
}

function basisSubtitle(nutrients: Nutrients, suffix: string): string {
  const calories = Math.round(nutrients.calories).toLocaleString('en-US')
  const protein = Math.round(nutrients.protein * 10) / 10
  const proteinText = Number.isInteger(protein) ? String(protein) : protein.toFixed(1)
  return `${calories} kcal · ${proteinText}g protein · ${suffix}`
}

export function sourceLabel(food: Food): string {
  if (food.source === 'open-food-facts') return 'Open Food Facts'
  if (food.source === 'usda') return food.brand.startsWith('USDA') ? food.brand : 'USDA'
  return 'Saved on this phone'
}

export function cloneEntriesForMeal(entries: LogEntry[], date: string, meal: Meal, now = Date.now()): LogEntry[] {
  return entries.map((entry) => ({
    ...entry,
    id: newId(),
    date,
    meal,
    nutrients: { ...entry.nutrients },
    createdAt: now,
    updatedAt: now,
  }))
}
