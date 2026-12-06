import { describe, expect, it } from 'vitest'
import { addDays, isWeekday } from '../lib/dates'
import { cloneEntriesForMeal } from '../lib/foods'
import { summarizeWindow } from '../lib/history'
import {
  addNutrients,
  ceilingStatus,
  convertQuantity,
  emptyNutrients,
  nutrientsForQuantity,
  proteinStatus,
  rollupDay,
  satFatStatus,
  scaleNutrients,
  trackedSugar,
} from '../lib/nutrients'
import { sugarLimitForDate, DEFAULT_SETTINGS } from '../lib/settings'
import type { Food, LogEntry, Nutrients } from '../lib/types'

const yogurt: Nutrients = {
  calories: 59,
  protein: 10.3,
  carbs: 3.6,
  fat: 0.4,
  saturatedFat: 0.1,
  fiber: 0,
  sugar: 3.6,
  addedSugar: 0,
  sodium: 36,
}

function entry(partial: Partial<LogEntry> & Pick<LogEntry, 'nutrients' | 'meal' | 'date'>): LogEntry {
  return {
    id: partial.id ?? 'entry',
    date: partial.date,
    meal: partial.meal,
    foodId: 'food',
    name: partial.name ?? 'Food',
    brand: '',
    quantity: partial.quantity ?? 1,
    unit: partial.unit ?? 'serving',
    servingLabel: 'serving',
    gramsPerServing: null,
    nutrients: partial.nutrients,
    createdAt: partial.createdAt ?? 1,
    updatedAt: 1,
  }
}

describe('nutrient math', () => {
  it('scales per 100 g and keeps unknown added sugar unknown', () => {
    const base = { ...yogurt, addedSugar: null }
    const scaled = scaleNutrients(base, 2.5)
    expect(scaled.protein).toBeCloseTo(25.75)
    expect(scaled.calories).toBeCloseTo(147.5)
    expect(scaled.sodium).toBeCloseTo(90)
    expect(scaled.addedSugar).toBeNull()
  })

  it('sums added sugar only when at least one value is known', () => {
    const unknown = { ...yogurt, addedSugar: null }
    const known = { ...yogurt, addedSugar: 2 }
    expect(addNutrients(unknown, unknown).addedSugar).toBeNull()
    expect(addNutrients(known, unknown).addedSugar).toBeCloseTo(2)
    expect(addNutrients(known, known).addedSugar).toBeCloseTo(4)
  })

  it('logs grams from per-100g data and servings from a label serving', () => {
    const food: Food = {
      id: 'y',
      name: 'Yogurt',
      brand: '',
      barcode: null,
      source: 'custom',
      externalId: null,
      sourceKey: 'custom:y',
      per100g: yogurt,
      perServing: { ...yogurt, calories: 100, protein: 17, saturatedFat: 0.17, sodium: 61, addedSugar: 0 },
      servingGrams: 170,
      servingLabel: 'container',
      favorite: false,
      lastUsedAt: null,
      lastQuantity: null,
      lastUnit: null,
      createdAt: 1,
      updatedAt: 1,
    }
    const grams = nutrientsForQuantity(food, 250, 'g')
    expect(grams?.protein).toBeCloseTo(25.75)
    expect(grams?.saturatedFat).toBeCloseTo(0.25)
    const servings = nutrientsForQuantity(food, 2, 'serving')
    expect(servings?.protein).toBeCloseTo(34)
    expect(servings?.calories).toBeCloseTo(200)
  })

  it('converts grams to servings and back, and refuses a food with no basis', () => {
    const food = { per100g: yogurt, perServing: null, servingGrams: 170 }
    expect(convertQuantity(food, 170, 'g', 'serving')).toBeCloseTo(1)
    expect(convertQuantity(food, 1, 'serving', 'g')).toBeCloseTo(170)
    expect(nutrientsForQuantity({ per100g: null, perServing: yogurt, servingGrams: 50 }, 25, 'g')?.protein).toBeCloseTo(5.15)
    expect(nutrientsForQuantity({ per100g: null, perServing: null, servingGrams: null }, 1, 'serving')).toBeNull()
  })

  it('reports protein remaining, the range, and saturated fat room or overage', () => {
    expect(proteinStatus(40, 50, 100)).toMatchObject({ state: 'under', remainingToMin: 10 })
    expect(proteinStatus(75, 50, 100).state).toBe('in-range')
    expect(proteinStatus(110, 100, 50)).toMatchObject({ state: 'over', overMax: 10, min: 50, max: 100 })
    expect(proteinStatus(49.96, 50, 100).state).toBe('in-range')
    const room = satFatStatus(13.4, 15, 20)
    expect(room.state).toBe('under-aim')
    expect(room.room).toBeCloseTo(6.6)
    expect(satFatStatus(17, 15, 20).state).toBe('in-range')
    expect(satFatStatus(22.2, 15, 20)).toMatchObject({ state: 'over', overBy: 2.2 })
    expect(ceilingStatus(1840, 2000, 0)).toMatchObject({ state: 'under', room: 160 })
  })

  it('uses added sugar for the tracked number and rolls a day up by meal', () => {
    expect(trackedSugar({ ...yogurt, sugar: 8, addedSugar: 2 })).toBe(2)
    expect(trackedSugar({ ...yogurt, sugar: 8, addedSugar: null })).toBe(8)
    const day = rollupDay([
      entry({ date: '2026-11-15', meal: 'breakfast', nutrients: { ...yogurt, protein: 20 }, createdAt: 2 }),
      entry({ date: '2026-11-15', meal: 'breakfast', nutrients: { ...yogurt, protein: 5, addedSugar: null }, createdAt: 1 }),
      entry({ date: '2026-11-15', meal: 'lunch', nutrients: emptyNutrients() }),
    ])
    expect(day.totals.protein).toBeCloseTo(25)
    expect(day.byMeal.breakfast.entries[0]?.createdAt).toBe(1)
    expect(day.addedSugarCoverage).toBe('partial')
    expect(day.trackedSugar).toBeCloseTo(0 + 3.6)
  })

  it('averages a window, including empty days, against the targets', () => {
    const dates = ['2026-11-14', '2026-11-15']
    const summary = summarizeWindow(
      dates,
      [
        entry({
          date: '2026-11-15',
          meal: 'dinner',
          nutrients: { ...emptyNutrients(), protein: 80, saturatedFat: 22, calories: 2000 },
        }),
      ],
      DEFAULT_SETTINGS,
    )
    expect(summary.loggedDays).toBe(1)
    expect(summary.proteinAvg).toBeCloseTo(40)
    expect(summary.proteinLoggedAvg).toBeCloseTo(80)
    expect(summary.proteinHitDays).toBe(1)
    expect(summary.satFatOverDays).toBe(1)
    expect(summary.points[0]?.protein).toBe(0)
  })

  it('copies a meal onto another date without reusing ids', () => {
    const original = entry({ id: 'a', date: '2026-11-14', meal: 'lunch', nutrients: yogurt })
    const [copy] = cloneEntriesForMeal([original], '2026-11-15', 'dinner', 50)
    expect(copy?.id).not.toBe('a')
    expect(copy?.date).toBe('2026-11-15')
    expect(copy?.meal).toBe('dinner')
    expect(copy?.nutrients.protein).toBeCloseTo(yogurt.protein)
    expect(copy?.nutrients).not.toBe(original.nutrients)
  })

  it('applies the weekday sugar limit only Monday through Friday', () => {
    const settings = { ...DEFAULT_SETTINGS, lowSugarWeekdays: true, weekdaySugarLimit: 25, sugarLimit: 40 }
    expect(isWeekday('2026-11-13')).toBe(true)
    expect(isWeekday('2026-11-15')).toBe(false)
    expect(sugarLimitForDate(settings, '2026-11-13')).toEqual({ grams: 25, weekday: true })
    expect(sugarLimitForDate(settings, '2026-11-15')).toEqual({ grams: 40, weekday: false })
    expect(sugarLimitForDate(DEFAULT_SETTINGS, '2026-11-13').grams).toBeNull()
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
  })
})
