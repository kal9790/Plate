import { newId } from './ids'
import { emptyNutrients } from './nutrients'
import type { LogEntry, Meal, Nutrients } from './types'

export type QuickEntryInput = {
  date: string
  meal: Meal
  label: string
  calories: number
  protein: number
  saturatedFat: number
  carbs: number
  fiber: number
}

export function isQuickFoodId(foodId: string): boolean {
  return foodId.startsWith('quick:')
}

export function quickEntryError(input: Pick<QuickEntryInput, 'calories' | 'protein' | 'saturatedFat' | 'carbs' | 'fiber'>): string | null {
  const values = [input.calories, input.protein, input.saturatedFat, input.carbs, input.fiber]
  if (values.some((value) => !Number.isFinite(value) || value < 0)) return 'Use numbers that are zero or more.'
  if (values.every((value) => value === 0)) return 'Enter calories or a macro before logging.'
  return null
}

/** A one-off log. It does not create a saved food. Fat is at least the saturated fat so the day stays consistent. */
export function buildQuickEntry(input: QuickEntryInput, now = Date.now()): LogEntry {
  const nutrients: Nutrients = {
    ...emptyNutrients(),
    calories: input.calories,
    protein: input.protein,
    saturatedFat: input.saturatedFat,
    fat: input.saturatedFat,
    carbs: input.carbs,
    fiber: input.fiber,
  }
  const id = newId()
  return {
    id,
    date: input.date,
    meal: input.meal,
    foodId: `quick:${id}`,
    name: input.label.trim() || 'Quick add',
    brand: '',
    quantity: 1,
    unit: 'serving',
    servingLabel: 'serving',
    gramsPerServing: null,
    nutrients,
    createdAt: now,
    updatedAt: now,
  }
}
