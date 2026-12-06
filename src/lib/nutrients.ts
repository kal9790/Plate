import type { AddedSugarCoverage, Food, LogEntry, LogUnit, Meal, Nutrients } from './types'

export const ZERO_NUTRIENTS: Nutrients = Object.freeze({
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  saturatedFat: 0,
  fiber: 0,
  sugar: 0,
  addedSugar: null,
  sodium: 0,
})

export function emptyNutrients(): Nutrients {
  return { ...ZERO_NUTRIENTS }
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function scaleNutrients(nutrients: Nutrients, factor: number): Nutrients {
  const added = nutrients.addedSugar
  return {
    calories: nutrients.calories * factor,
    protein: nutrients.protein * factor,
    carbs: nutrients.carbs * factor,
    fat: nutrients.fat * factor,
    saturatedFat: nutrients.saturatedFat * factor,
    fiber: nutrients.fiber * factor,
    sugar: nutrients.sugar * factor,
    addedSugar: added == null ? null : added * factor,
    sodium: nutrients.sodium * factor,
  }
}

export function addNutrients(left: Nutrients, right: Nutrients): Nutrients {
  const added =
    left.addedSugar == null && right.addedSugar == null
      ? null
      : (left.addedSugar ?? 0) + (right.addedSugar ?? 0)
  return {
    calories: left.calories + right.calories,
    protein: left.protein + right.protein,
    carbs: left.carbs + right.carbs,
    fat: left.fat + right.fat,
    saturatedFat: left.saturatedFat + right.saturatedFat,
    fiber: left.fiber + right.fiber,
    sugar: left.sugar + right.sugar,
    addedSugar: added,
    sodium: left.sodium + right.sodium,
  }
}

export function sumNutrients(items: Nutrients[]): Nutrients {
  return items.reduce(addNutrients, emptyNutrients())
}

/** Added sugar when the label has it, otherwise total sugar. */
export function trackedSugar(nutrients: Nutrients): number {
  return nutrients.addedSugar ?? nutrients.sugar
}

export function addedSugarCoverage(items: Nutrients[]): AddedSugarCoverage {
  if (items.length === 0) return 'none'
  const known = items.filter((item) => item.addedSugar != null).length
  if (known === 0) return 'none'
  if (known === items.length) return 'full'
  return 'partial'
}

export type FoodBasis = {
  per100g: Nutrients | null
  perServing: Nutrients | null
  servingGrams: number | null
}

export function canLogInGrams(food: FoodBasis): boolean {
  if (food.per100g) return true
  return Boolean(food.perServing && food.servingGrams && food.servingGrams > 0)
}

export function canLogAsServing(food: FoodBasis): boolean {
  if (food.perServing) return true
  return Boolean(food.per100g && food.servingGrams && food.servingGrams > 0)
}

export function nutrientsForQuantity(food: FoodBasis, quantity: number, unit: LogUnit): Nutrients | null {
  if (!Number.isFinite(quantity) || quantity < 0) return null
  if (unit === 'g') {
    if (food.per100g) return scaleNutrients(food.per100g, quantity / 100)
    if (food.perServing && food.servingGrams && food.servingGrams > 0) {
      return scaleNutrients(food.perServing, quantity / food.servingGrams)
    }
    return null
  }
  if (food.perServing) return scaleNutrients(food.perServing, quantity)
  if (food.per100g && food.servingGrams && food.servingGrams > 0) {
    return scaleNutrients(food.per100g, (food.servingGrams * quantity) / 100)
  }
  return null
}

export function convertQuantity(food: FoodBasis, quantity: number, from: LogUnit, to: LogUnit): number | null {
  if (from === to) return quantity
  if (!food.servingGrams || food.servingGrams <= 0) return null
  if (from === 'g' && to === 'serving') return quantity / food.servingGrams
  if (from === 'serving' && to === 'g') return quantity * food.servingGrams
  return null
}

export type ProteinStatus = {
  grams: number
  min: number
  max: number
  remainingToMin: number
  overMax: number
  state: 'under' | 'in-range' | 'over'
}

export function proteinStatus(rawGrams: number, rawMin: number, rawMax: number): ProteinStatus {
  const grams = round1(rawGrams)
  const min = round1(Math.min(rawMin, rawMax))
  const max = round1(Math.max(rawMin, rawMax))
  if (grams < min) {
    return { grams, min, max, remainingToMin: round1(min - grams), overMax: 0, state: 'under' }
  }
  if (grams > max) {
    return { grams, min, max, remainingToMin: 0, overMax: round1(grams - max), state: 'over' }
  }
  return { grams, min, max, remainingToMin: 0, overMax: 0, state: 'in-range' }
}

export type SatFatStatus = {
  grams: number
  aimMin: number
  limit: number
  room: number
  overBy: number
  state: 'under-aim' | 'in-range' | 'over'
}

export function satFatStatus(rawGrams: number, rawAimMin: number, rawLimit: number): SatFatStatus {
  const grams = round1(rawGrams)
  const limit = round1(rawLimit)
  const aimMin = round1(Math.min(rawAimMin, limit))
  const room = round1(limit - grams)
  const overBy = round1(Math.max(0, grams - limit))
  let state: SatFatStatus['state'] = 'in-range'
  if (grams > limit) state = 'over'
  else if (grams < aimMin) state = 'under-aim'
  return { grams, aimMin, limit, room, overBy, state }
}

export type CeilingStatus = {
  value: number
  target: number
  room: number
  overBy: number
  state: 'under' | 'over'
}

export function ceilingStatus(rawValue: number, rawTarget: number, digits = 1): CeilingStatus {
  const factor = 10 ** digits
  const round = (value: number) => Math.round(value * factor) / factor
  const value = round(rawValue)
  const target = round(rawTarget)
  const overBy = round(Math.max(0, value - target))
  const room = round(target - value)
  return { value, target, room, overBy, state: value > target ? 'over' : 'under' }
}

export type FloorStatus = {
  value: number
  target: number
  remaining: number
  state: 'under' | 'met'
}

export function floorStatus(rawValue: number, rawTarget: number): FloorStatus {
  const value = round1(rawValue)
  const target = round1(rawTarget)
  const remaining = round1(Math.max(0, target - value))
  return { value, target, remaining, state: value >= target ? 'met' : 'under' }
}

export function deriveBases(
  mode: 'per100g' | 'perServing',
  nutrients: Nutrients,
  servingGrams: number | null,
): { per100g: Nutrients | null; perServing: Nutrients | null } {
  if (mode === 'per100g') {
    return {
      per100g: nutrients,
      perServing: servingGrams && servingGrams > 0 ? scaleNutrients(nutrients, servingGrams / 100) : null,
    }
  }
  return {
    perServing: nutrients,
    per100g: servingGrams && servingGrams > 0 ? scaleNutrients(nutrients, 100 / servingGrams) : null,
  }
}

export type MealBucket = {
  entries: LogEntry[]
  totals: Nutrients
}

export type DayRollup = {
  totals: Nutrients
  trackedSugar: number
  addedSugarCoverage: AddedSugarCoverage
  byMeal: Record<Meal, MealBucket>
}

const MEAL_ORDER: Meal[] = ['breakfast', 'lunch', 'dinner', 'snacks']

export function rollupDay(entries: LogEntry[]): DayRollup {
  const byMeal = Object.fromEntries(
    MEAL_ORDER.map((meal) => [meal, { entries: [] as LogEntry[], totals: emptyNutrients() }]),
  ) as Record<Meal, MealBucket>

  for (const entry of entries) {
    const bucket = byMeal[entry.meal]
    bucket.entries.push(entry)
    bucket.totals = addNutrients(bucket.totals, entry.nutrients)
  }

  for (const meal of MEAL_ORDER) {
    byMeal[meal].entries.sort((a, b) => a.createdAt - b.createdAt)
  }

  const nutrients = entries.map((entry) => entry.nutrients)
  return {
    totals: sumNutrients(nutrients),
    trackedSugar: nutrients.reduce((sum, item) => sum + trackedSugar(item), 0),
    addedSugarCoverage: addedSugarCoverage(nutrients),
    byMeal,
  }
}

export function rescaleEntry(entry: LogEntry, quantity: number): Nutrients | null {
  if (entry.quantity <= 0 || quantity < 0) return null
  return scaleNutrients(entry.nutrients, quantity / entry.quantity)
}

export function foodHasBasis(food: Pick<Food, 'per100g' | 'perServing' | 'servingGrams'>): boolean {
  return canLogInGrams(food) || canLogAsServing(food)
}
