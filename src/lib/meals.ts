import type { Meal } from './types'

export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
]

export function isMeal(value: string | null | undefined): value is Meal {
  return MEALS.some((meal) => meal.id === value)
}

export function mealLabel(meal: Meal): string {
  return MEALS.find((item) => item.id === meal)?.label ?? meal
}

export function suggestMeal(hour: number): Meal {
  if (hour < 11) return 'breakfast'
  if (hour < 15) return 'lunch'
  if (hour < 21) return 'dinner'
  return 'snacks'
}
