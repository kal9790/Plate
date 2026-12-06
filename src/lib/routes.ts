import { nutrientSlug, type NutrientKey } from './breakdown'
import { todayISO } from './dates'
import type { Meal } from './types'

export function dayPath(date: string, today = todayISO()): string {
  return date === today ? '/' : `/day/${date}`
}

export function addPath(date: string, meal: Meal): string {
  return `/add/${date}/${meal}`
}

export function scanPath(date: string, meal: Meal): string {
  return `/scan/${date}/${meal}`
}

export function copyPath(date: string, meal: Meal): string {
  return `/copy/${date}/${meal}`
}

export function foodPath(id: string, date: string, meal: Meal): string {
  return `/food/${id}/${date}/${meal}`
}

export function editFoodPath(id: string, date: string, meal: Meal): string {
  return `/food/${id}/edit/${date}/${meal}`
}

export function newFoodPath(date: string, meal: Meal, barcode?: string): string {
  const path = `/food/new/${date}/${meal}`
  return barcode ? `${path}?barcode=${encodeURIComponent(barcode)}` : path
}

export function entryPath(id: string): string {
  return `/entry/${id}`
}

export function breakdownPath(date: string, key: NutrientKey): string {
  return `/breakdown/${date}/${nutrientSlug(key)}`
}

export function workoutPath(date: string): string {
  return `/workout/${date}`
}

export function templateListPath(): string {
  return '/workouts/templates'
}

export function templateEditPath(id: string): string {
  return `/workouts/templates/${id}`
}

export function exerciseHistoryPath(name: string): string {
  return `/workouts/exercise/${encodeURIComponent(name)}`
}
