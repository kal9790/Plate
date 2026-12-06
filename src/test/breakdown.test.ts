import { describe, expect, it } from 'vitest'
import { foodContributions, formatShare, nutrientAmount, nutrientFromSlug, nutrientTarget } from '../lib/breakdown'
import { DEFAULT_SETTINGS } from '../lib/settings'
import type { LogEntry, Nutrients } from '../lib/types'

const base: Nutrients = {
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  saturatedFat: 0,
  fiber: 0,
  sugar: 0,
  addedSugar: null,
  sodium: 0,
}

function entry(id: string, name: string, nutrients: Partial<Nutrients>, meal: LogEntry['meal'] = 'dinner'): LogEntry {
  return {
    id,
    date: '2026-11-15',
    meal,
    foodId: id,
    name,
    brand: '',
    quantity: 1,
    unit: 'serving',
    servingLabel: 'serving',
    gramsPerServing: null,
    nutrients: { ...base, ...nutrients },
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('food contributions', () => {
  it('sorts saturated fat highest first and shares the day and the 15g limit', () => {
    const { total, rows } = foodContributions(
      [
        entry('apple', 'Apple', { saturatedFat: 0.1 }, 'snacks'),
        entry('salmon', 'Salmon', { saturatedFat: 4.3 }),
        entry('eggs', 'Eggs', { saturatedFat: 3.2 }, 'breakfast'),
      ],
      'saturatedFat',
      15,
    )
    expect(total).toBeCloseTo(7.6)
    expect(rows.map((row) => row.name)).toEqual(['Salmon', 'Eggs', 'Apple'])
    expect(rows[0]?.shareOfDay).toBeCloseTo(4.3 / 7.6)
    expect(rows[0]?.shareOfTarget).toBeCloseTo(4.3 / 15)
    expect(rows[0]?.detail).toBe('Dinner · 1 serving')
    expect(formatShare(4.3 / 15)).toBe('29%')
  })

  it('uses added sugar when a food has it, and does not divide by zero', () => {
    const withAdded = entry('yogurt', 'Yogurt', { sugar: 8, addedSugar: 2 })
    const totalOnly = entry('apple', 'Apple', { sugar: 4, addedSugar: null })
    expect(nutrientAmount(withAdded.nutrients, 'sugar')).toBe(2)
    expect(nutrientAmount(totalOnly.nutrients, 'sugar')).toBe(4)
    const { total, rows } = foodContributions([withAdded, totalOnly], 'sugar', null)
    expect(total).toBeCloseTo(6)
    expect(rows[0]?.name).toBe('Apple')
    expect(rows[0]?.shareOfTarget).toBeNull()
    const empty = foodContributions([], 'protein', 50)
    expect(empty.total).toBe(0)
    expect(empty.rows).toEqual([])
  })

  it('picks the protein floor and the saturated-fat limit, and leaves calories open', () => {
    expect(nutrientTarget('protein', DEFAULT_SETTINGS, '2026-11-16')).toEqual({ value: 50, kind: 'goal' })
    expect(nutrientTarget('saturatedFat', DEFAULT_SETTINGS, '2026-11-16')).toEqual({ value: 20, kind: 'limit' })
    expect(nutrientTarget('calories', DEFAULT_SETTINGS, '2026-11-16')).toBeNull()
    const weekday = {
      ...DEFAULT_SETTINGS,
      lowSugarWeekdays: true,
      weekdaySugarLimit: 25,
      sugarLimit: 40,
    }
    expect(nutrientTarget('sugar', weekday, '2026-11-16')?.value).toBe(25)
    expect(nutrientTarget('sugar', weekday, '2026-11-15')?.value).toBe(40)
    expect(nutrientFromSlug('saturated-fat')).toBe('saturatedFat')
    expect(nutrientFromSlug('nope')).toBeNull()
    expect(formatShare(0.004)).toBe('<1%')
  })
})
