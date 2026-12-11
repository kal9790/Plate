import { buildEntry } from './foods'
import { isQuickFoodId } from './quickAdd'
import { newId } from './ids'
import type { Food, LogEntry, Meal, MealCombo, MealComboItem } from './types'

export function comboFromEntries(name: string, entries: LogEntry[], foods: Food[], meal: Meal | null, now = Date.now()): MealCombo | null {
  const known = new Set(foods.map((food) => food.id))
  const items: MealComboItem[] = []
  for (const entry of entries) {
    if (!entry.foodId || isQuickFoodId(entry.foodId) || !known.has(entry.foodId)) continue
    items.push({ foodId: entry.foodId, name: entry.name, quantity: entry.quantity, unit: entry.unit })
  }
  const trimmed = name.trim()
  if (!trimmed || items.length === 0) return null
  return { id: newId(), name: trimmed, meal, items, createdAt: now, updatedAt: now }
}

export function comboEntries(
  combo: MealCombo,
  foods: Food[],
  input: { date: string; meal: Meal },
  now = Date.now(),
): { entries: LogEntry[]; foods: Food[]; missing: string[] } {
  const entries: LogEntry[] = []
  const used: Food[] = []
  const missing: string[] = []
  for (const item of combo.items) {
    const food = foods.find((candidate) => candidate.id === item.foodId)
    if (!food) {
      missing.push(item.name)
      continue
    }
    const entry = buildEntry(food, { date: input.date, meal: input.meal, quantity: item.quantity, unit: item.unit }, now)
    if (!entry) {
      missing.push(food.name)
      continue
    }
    entries.push(entry)
    used.push(food)
  }
  return { entries, foods: used, missing }
}
