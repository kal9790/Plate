import { isWeekday } from './dates'
import type { Settings } from './types'

/** USDA's published shared demo key. A personal key belongs in Settings or VITE_USDA_API_KEY. */
export const USDA_DEMO_KEY = 'DEMO_KEY'

/** Example targets for a fresh install. Change them in Settings. */
export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  proteinMin: 50,
  proteinMax: 100,
  satFatAimMin: 15,
  satFatLimit: 20,
  calorieTarget: null,
  carbTarget: null,
  fatTarget: null,
  fiberTarget: null,
  sugarLimit: null,
  sodiumLimit: null,
  lowSugarWeekdays: false,
  weekdaySugarLimit: null,
  addActiveCalories: false,
  usdaApiKey: '',
  updatedAt: 0,
}

export function readUsdaEnvKey(): string {
  const value = import.meta.env.VITE_USDA_API_KEY
  return typeof value === 'string' ? value.trim() : ''
}

/** On-phone Settings win. A build-time env key is next. The shared demo key is last. */
export function usdaKey(settings: Settings, envKey = readUsdaEnvKey()): string {
  const trimmed = settings.usdaApiKey.trim()
  if (trimmed) return trimmed
  return envKey.trim() || USDA_DEMO_KEY
}

export function sugarLimitForDate(settings: Settings, date: string): { grams: number | null; weekday: boolean } {
  if (settings.lowSugarWeekdays && settings.weekdaySugarLimit != null && isWeekday(date)) {
    return { grams: settings.weekdaySugarLimit, weekday: true }
  }
  if (settings.sugarLimit != null) return { grams: settings.sugarLimit, weekday: false }
  return { grams: null, weekday: false }
}
