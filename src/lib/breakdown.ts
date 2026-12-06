import { entryAmountLabel } from './format'
import { mealLabel } from './meals'
import { trackedSugar } from './nutrients'
import { sugarLimitForDate } from './settings'
import type { LogEntry, Meal, Nutrients, Settings } from './types'

export const NUTRIENT_KEYS = [
  'calories',
  'protein',
  'carbs',
  'fat',
  'saturatedFat',
  'fiber',
  'sugar',
  'sodium',
] as const

export type NutrientKey = (typeof NUTRIENT_KEYS)[number]

const SLUGS: Record<NutrientKey, string> = {
  calories: 'calories',
  protein: 'protein',
  carbs: 'carbs',
  fat: 'fat',
  saturatedFat: 'saturated-fat',
  fiber: 'fiber',
  sugar: 'sugar',
  sodium: 'sodium',
}

const FROM_SLUG = Object.fromEntries(NUTRIENT_KEYS.map((key) => [SLUGS[key], key])) as Record<string, NutrientKey>

export function nutrientSlug(key: NutrientKey): string {
  return SLUGS[key]
}

export function nutrientFromSlug(slug: string | undefined): NutrientKey | null {
  if (!slug) return null
  return FROM_SLUG[slug] ?? null
}

export function nutrientTitle(key: NutrientKey, addedSugarOnly: boolean): string {
  if (key === 'sugar' && addedSugarOnly) return 'Added sugar'
  if (key === 'saturatedFat') return 'Saturated fat'
  return key.charAt(0).toUpperCase() + key.slice(1)
}

export function nutrientAmount(nutrients: Nutrients, key: NutrientKey): number {
  if (key === 'sugar') return trackedSugar(nutrients)
  const value = nutrients[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

export type NutrientTarget = {
  value: number
  kind: 'goal' | 'limit' | 'target'
}

export function nutrientTarget(key: NutrientKey, settings: Settings, date: string): NutrientTarget | null {
  const pick = (value: number | null | undefined, kind: NutrientTarget['kind']): NutrientTarget | null => {
    if (value == null || !Number.isFinite(value) || value <= 0) return null
    return { value, kind }
  }
  if (key === 'protein') return pick(settings.proteinMin, 'goal')
  if (key === 'saturatedFat') return pick(settings.satFatLimit, 'limit')
  if (key === 'calories') return pick(settings.calorieTarget, 'target')
  if (key === 'carbs') return pick(settings.carbTarget, 'target')
  if (key === 'fat') return pick(settings.fatTarget, 'target')
  if (key === 'fiber') return pick(settings.fiberTarget, 'goal')
  if (key === 'sodium') return pick(settings.sodiumLimit, 'limit')
  const sugar = sugarLimitForDate(settings, date)
  return pick(sugar.grams, sugar.weekday ? 'limit' : 'limit')
}

export type FoodContribution = {
  entryId: string
  name: string
  meal: Meal
  detail: string
  amount: number
  shareOfDay: number
  shareOfTarget: number | null
}

export function foodContributions(
  entries: LogEntry[],
  key: NutrientKey,
  target: number | null,
): { total: number; rows: FoodContribution[] } {
  const amounts = entries.map((entry) => nutrientAmount(entry.nutrients, key))
  const total = amounts.reduce((sum, amount) => sum + amount, 0)
  const rows = entries.map((entry, index) => {
    const amount = amounts[index] ?? 0
    return {
      entryId: entry.id,
      name: entry.name,
      meal: entry.meal,
      detail: `${mealLabel(entry.meal)} · ${entryAmountLabel(entry)}`,
      amount,
      shareOfDay: total > 0 ? amount / total : 0,
      shareOfTarget: target != null && target > 0 ? amount / target : null,
    }
  })
  rows.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name) || a.entryId.localeCompare(b.entryId))
  return { total, rows }
}

export function formatShare(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '0%'
  const percent = ratio * 100
  if (percent > 0 && percent < 1) return '<1%'
  return `${Math.round(percent)}%`
}
