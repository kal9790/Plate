import { isISODate } from './dates'
import { newId } from './ids'
import { isMeal } from './meals'
import { DEFAULT_SETTINGS } from './settings'
import type {
  BackupFile,
  DayActivity,
  DayNote,
  Food,
  FoodSource,
  LiftExercise,
  LiftGear,
  LiftSession,
  LiftSet,
  LiftTemplate,
  LiftTemplateExercise,
  LogEntry,
  LogUnit,
  MealCombo,
  MealComboItem,
  Nutrients,
  Settings,
  Workout,
} from './types'

const GEARS: LiftGear[] = ['barbell', 'dumbbell', 'bodyweight', 'machine']

const SOURCES: FoodSource[] = ['custom', 'open-food-facts', 'usda']

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2)
}

export function parseBackup(raw: string): BackupFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  if (!parsed || typeof parsed !== 'object') throw new Error("This file isn't a Plate backup.")
  const record = parsed as Record<string, unknown>
  if (record.app !== 'plate' || (record.version !== 1 && record.version !== 2 && record.version !== 3)) {
    throw new Error("This file isn't a Plate backup.")
  }
  if (!Array.isArray(record.foods) || !Array.isArray(record.entries) || !Array.isArray(record.days)) {
    throw new Error('This backup is missing foods, entries, or days.')
  }
  const version = record.version === 1 ? 1 : record.version === 2 ? 2 : 3
  return {
    app: 'plate',
    version,
    exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
    foods: record.foods.map((food, index) => sanitizeFood(food, index)),
    entries: record.entries.map((entry, index) => sanitizeEntry(entry, index)),
    settings: sanitizeSettings(record.settings),
    days: record.days.map((day, index) => sanitizeDay(day, index)).filter((day): day is DayNote => day !== null),
    activity: Array.isArray(record.activity) ? record.activity.map((item, index) => sanitizeActivity(item, index)) : [],
    strengthTemplates: Array.isArray(record.strengthTemplates)
      ? record.strengthTemplates.map((item, index) => sanitizeTemplate(item, index))
      : [],
    strengthSessions: Array.isArray(record.strengthSessions)
      ? record.strengthSessions.map((item, index) => sanitizeSession(item, index))
      : [],
    mealCombos: Object.prototype.hasOwnProperty.call(record, 'mealCombos')
      ? Array.isArray(record.mealCombos)
        ? record.mealCombos.map((item, index) => sanitizeCombo(item, index))
        : []
      : undefined,
  }
}

function sanitizeFood(value: unknown, index: number): Food {
  const food = expectRecord(value, `Food ${index + 1}`)
  const id = expectString(food.id, `Food ${index + 1} is missing an id.`)
  const name = expectString(food.name, `Food ${index + 1} is missing a name.`)
  const source = SOURCES.includes(food.source as FoodSource) ? (food.source as FoodSource) : 'custom'
  const now = Date.now()
  return {
    id,
    name,
    brand: typeof food.brand === 'string' ? food.brand : '',
    barcode: typeof food.barcode === 'string' && food.barcode ? food.barcode : null,
    source,
    externalId: typeof food.externalId === 'string' && food.externalId ? food.externalId : null,
    sourceKey: typeof food.sourceKey === 'string' && food.sourceKey ? food.sourceKey : `custom:${id}`,
    per100g: food.per100g == null ? null : asNutrients(food.per100g, `Food ${index + 1}`),
    perServing: food.perServing == null ? null : asNutrients(food.perServing, `Food ${index + 1}`),
    servingGrams: typeof food.servingGrams === 'number' && Number.isFinite(food.servingGrams) ? food.servingGrams : null,
    servingLabel: typeof food.servingLabel === 'string' && food.servingLabel ? food.servingLabel : 'serving',
    favorite: food.favorite === true,
    lastUsedAt: typeof food.lastUsedAt === 'number' ? food.lastUsedAt : null,
    lastQuantity: typeof food.lastQuantity === 'number' ? food.lastQuantity : null,
    lastUnit: food.lastUnit === 'g' || food.lastUnit === 'serving' ? food.lastUnit : null,
    createdAt: typeof food.createdAt === 'number' ? food.createdAt : now,
    updatedAt: typeof food.updatedAt === 'number' ? food.updatedAt : now,
  }
}

function sanitizeEntry(value: unknown, index: number): LogEntry {
  const entry = expectRecord(value, `Entry ${index + 1}`)
  const date = expectString(entry.date, `Entry ${index + 1} is missing a date.`)
  if (!isISODate(date)) throw new Error(`Entry ${index + 1} has a bad date.`)
  const meal = typeof entry.meal === 'string' ? entry.meal : ''
  if (!isMeal(meal)) throw new Error(`Entry ${index + 1} has a bad meal.`)
  const unit: LogUnit = entry.unit === 'g' ? 'g' : 'serving'
  const quantity = typeof entry.quantity === 'number' && Number.isFinite(entry.quantity) ? entry.quantity : 0
  const now = Date.now()
  return {
    id: expectString(entry.id, `Entry ${index + 1} is missing an id.`),
    date,
    meal,
    foodId: typeof entry.foodId === 'string' ? entry.foodId : '',
    name: expectString(entry.name, `Entry ${index + 1} is missing a name.`),
    brand: typeof entry.brand === 'string' ? entry.brand : '',
    quantity,
    unit,
    servingLabel: typeof entry.servingLabel === 'string' && entry.servingLabel ? entry.servingLabel : 'serving',
    gramsPerServing:
      typeof entry.gramsPerServing === 'number' && Number.isFinite(entry.gramsPerServing) ? entry.gramsPerServing : null,
    nutrients: asNutrients(entry.nutrients, `Entry ${index + 1}`),
    createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : now,
    updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : now,
  }
}

function sanitizeDay(value: unknown, index: number): DayNote | null {
  if (!value || typeof value !== 'object') throw new Error(`Day ${index + 1} is not an object.`)
  const day = value as Record<string, unknown>
  if (typeof day.date !== 'string' || !isISODate(day.date)) return null
  return { date: day.date, creatineTaken: day.creatineTaken === true }
}

export function sanitizeSettings(value: unknown): Settings {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const numberOr = (key: keyof Settings, fallback: number) => {
    const next = source[key]
    return typeof next === 'number' && Number.isFinite(next) ? next : fallback
  }
  const optional = (key: keyof Settings) => {
    const next = source[key]
    if (next == null || next === '') return null
    return typeof next === 'number' && Number.isFinite(next) ? next : null
  }
  return {
    id: 'app',
    proteinMin: numberOr('proteinMin', DEFAULT_SETTINGS.proteinMin),
    proteinMax: numberOr('proteinMax', DEFAULT_SETTINGS.proteinMax),
    satFatAimMin: numberOr('satFatAimMin', DEFAULT_SETTINGS.satFatAimMin),
    satFatLimit: numberOr('satFatLimit', DEFAULT_SETTINGS.satFatLimit),
    calorieTarget: optional('calorieTarget'),
    carbTarget: optional('carbTarget'),
    fatTarget: optional('fatTarget'),
    fiberTarget: optional('fiberTarget'),
    sugarLimit: optional('sugarLimit'),
    sodiumLimit: optional('sodiumLimit'),
    lowSugarWeekdays: source.lowSugarWeekdays === true,
    weekdaySugarLimit: optional('weekdaySugarLimit'),
    addActiveCalories: source.addActiveCalories === true,
    usdaApiKey: typeof source.usdaApiKey === 'string' ? source.usdaApiKey : '',
    updatedAt: typeof source.updatedAt === 'number' ? source.updatedAt : 0,
  }
}

function asNutrients(value: unknown, label: string): Nutrients {
  const record = expectRecord(value, `${label} is missing nutrition data.`)
  const numberOrZero = (key: string) => {
    const next = record[key]
    if (next == null) return 0
    if (typeof next !== 'number' || !Number.isFinite(next)) {
      throw new Error(`${label} has a bad ${key} value.`)
    }
    return next
  }
  let addedSugar: number | null = null
  if (record.addedSugar != null) {
    if (typeof record.addedSugar !== 'number' || !Number.isFinite(record.addedSugar)) {
      throw new Error(`${label} has a bad added sugar value.`)
    }
    addedSugar = record.addedSugar
  }
  return {
    calories: numberOrZero('calories'),
    protein: numberOrZero('protein'),
    carbs: numberOrZero('carbs'),
    fat: numberOrZero('fat'),
    saturatedFat: numberOrZero('saturatedFat'),
    fiber: numberOrZero('fiber'),
    sugar: numberOrZero('sugar'),
    addedSugar,
    sodium: numberOrZero('sodium'),
  }
}

function sanitizeActivity(value: unknown, index: number): DayActivity {
  const activity = expectRecord(value, `Activity ${index + 1} is not an object.`)
  const date = expectString(activity.date, `Activity ${index + 1} is missing a date.`)
  if (!isISODate(date)) throw new Error(`Activity ${index + 1} has a bad date.`)
  const workouts = Array.isArray(activity.workouts) ? activity.workouts.map((item) => sanitizeWorkout(item)) : []
  return {
    date,
    activeKcal: optionalNumber(activity.activeKcal),
    restingKcal: optionalNumber(activity.restingKcal),
    steps: optionalNumber(activity.steps),
    weightKg: optionalNumber(activity.weightKg),
    workouts,
    updatedAt: typeof activity.updatedAt === 'number' ? activity.updatedAt : Date.now(),
  }
}

function sanitizeCombo(value: unknown, index: number): MealCombo {
  const combo = expectRecord(value, `Combo ${index + 1} is not an object.`)
  const now = Date.now()
  const meal = combo.meal === 'breakfast' || combo.meal === 'lunch' || combo.meal === 'dinner' || combo.meal === 'snacks' ? combo.meal : null
  return {
    id: expectString(combo.id, `Combo ${index + 1} is missing an id.`),
    name: expectString(combo.name, `Combo ${index + 1} is missing a name.`),
    meal,
    items: Array.isArray(combo.items) ? combo.items.map((item, itemIndex) => sanitizeComboItem(item, index, itemIndex)) : [],
    createdAt: typeof combo.createdAt === 'number' ? combo.createdAt : now,
    updatedAt: typeof combo.updatedAt === 'number' ? combo.updatedAt : now,
  }
}

function sanitizeComboItem(value: unknown, comboIndex: number, index: number): MealComboItem {
  const item = expectRecord(value, `Combo ${comboIndex + 1} item ${index + 1} is not an object.`)
  const quantity = typeof item.quantity === 'number' && Number.isFinite(item.quantity) ? item.quantity : 0
  return {
    foodId: expectString(item.foodId, `Combo ${comboIndex + 1} item ${index + 1} is missing a food.`),
    name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Food',
    quantity,
    unit: item.unit === 'g' ? 'g' : 'serving',
  }
}

function sanitizeWorkout(value: unknown): Workout {
  const workout = expectRecord(value, 'A workout in the backup is not an object.')
  const type = typeof workout.type === 'string' && workout.type.trim() ? workout.type.trim() : 'Workout'
  const minutes = optionalNumber(workout.minutes) ?? 0
  return { type, minutes, kcal: optionalNumber(workout.kcal) }
}

function sanitizeTemplate(value: unknown, index: number): LiftTemplate {
  const template = expectRecord(value, `Template ${index + 1} is not an object.`)
  const exercises = Array.isArray(template.exercises) ? template.exercises.map((item, exerciseIndex) => sanitizeTemplateExercise(item, index, exerciseIndex)) : []
  return {
    id: expectString(template.id, `Template ${index + 1} is missing an id.`),
    name: expectString(template.name, `Template ${index + 1} is missing a name.`),
    sort: typeof template.sort === 'number' && Number.isFinite(template.sort) ? template.sort : index,
    exercises,
    updatedAt: typeof template.updatedAt === 'number' ? template.updatedAt : 0,
  }
}

function sanitizeTemplateExercise(value: unknown, templateIndex: number, index: number): LiftTemplateExercise {
  const exercise = expectRecord(value, `Template ${templateIndex + 1} exercise ${index + 1} is not an object.`)
  const repMin = positiveInt(exercise.repMin, 8)
  const repMax = Math.max(repMin, positiveInt(exercise.repMax, repMin))
  return {
    id: expectString(exercise.id, `Template ${templateIndex + 1} exercise ${index + 1} is missing an id.`),
    name: expectString(exercise.name, `Template ${templateIndex + 1} exercise ${index + 1} is missing a name.`),
    sets: positiveInt(exercise.sets, 3),
    repMin,
    repMax,
    gear: gearOf(exercise.gear),
  }
}

function sanitizeSession(value: unknown, index: number): LiftSession {
  const session = expectRecord(value, `Workout ${index + 1} is not an object.`)
  const date = expectString(session.date, `Workout ${index + 1} is missing a date.`)
  if (!isISODate(date)) throw new Error(`Workout ${index + 1} has a bad date.`)
  const now = Date.now()
  return {
    id: expectString(session.id, `Workout ${index + 1} is missing an id.`),
    date,
    templateId: typeof session.templateId === 'string' && session.templateId ? session.templateId : null,
    name: typeof session.name === 'string' && session.name.trim() ? session.name.trim() : 'Workout',
    notes: typeof session.notes === 'string' ? session.notes : '',
    exercises: Array.isArray(session.exercises) ? session.exercises.map((item, exerciseIndex) => sanitizeLoggedExercise(item, index, exerciseIndex)) : [],
    createdAt: typeof session.createdAt === 'number' ? session.createdAt : now,
    updatedAt: typeof session.updatedAt === 'number' ? session.updatedAt : now,
  }
}

function sanitizeLoggedExercise(value: unknown, sessionIndex: number, index: number): LiftExercise {
  const exercise = expectRecord(value, `Workout ${sessionIndex + 1} exercise ${index + 1} is not an object.`)
  const repMin = positiveInt(exercise.repMin, 8)
  const repMax = Math.max(repMin, positiveInt(exercise.repMax, repMin))
  return {
    id: expectString(exercise.id, `Workout ${sessionIndex + 1} exercise ${index + 1} is missing an id.`),
    name: expectString(exercise.name, `Workout ${sessionIndex + 1} exercise ${index + 1} is missing a name.`),
    setsTarget: positiveInt(exercise.setsTarget, 3),
    repMin,
    repMax,
    gear: gearOf(exercise.gear),
    sets: Array.isArray(exercise.sets) ? exercise.sets.map((item) => sanitizeSet(item)) : [],
  }
}

function sanitizeSet(value: unknown): LiftSet {
  const set = expectRecord(value, 'A set in the backup is not an object.')
  return {
    id: typeof set.id === 'string' && set.id ? set.id : newId(),
    weightLb: optionalNumber(set.weightLb),
    reps: optionalNumber(set.reps),
    done: set.done === true,
  }
}

function gearOf(value: unknown): LiftGear {
  return GEARS.includes(value as LiftGear) ? (value as LiftGear) : 'barbell'
}

function positiveInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback
  return Math.round(value)
}

function optionalNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return value
}

function expectRecord(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new Error(message)
  return value as Record<string, unknown>
}

function expectString(value: unknown, message: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(message)
  return value
}
