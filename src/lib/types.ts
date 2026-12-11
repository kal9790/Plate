export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks'

export type LogUnit = 'g' | 'serving'

export type FoodSource = 'custom' | 'open-food-facts' | 'usda'

export type AddedSugarCoverage = 'none' | 'partial' | 'full'

export type Nutrients = {
  calories: number
  protein: number
  carbs: number
  fat: number
  saturatedFat: number
  fiber: number
  sugar: number
  addedSugar: number | null
  sodium: number
}

export type Food = {
  id: string
  name: string
  brand: string
  barcode: string | null
  source: FoodSource
  externalId: string | null
  sourceKey: string
  per100g: Nutrients | null
  perServing: Nutrients | null
  servingGrams: number | null
  servingLabel: string
  favorite: boolean
  lastUsedAt: number | null
  lastQuantity: number | null
  lastUnit: LogUnit | null
  createdAt: number
  updatedAt: number
}

export type LogEntry = {
  id: string
  date: string
  meal: Meal
  foodId: string
  name: string
  brand: string
  quantity: number
  unit: LogUnit
  servingLabel: string
  gramsPerServing: number | null
  nutrients: Nutrients
  createdAt: number
  updatedAt: number
}

export type Settings = {
  id: 'app'
  proteinMin: number
  proteinMax: number
  satFatAimMin: number
  satFatLimit: number
  calorieTarget: number | null
  carbTarget: number | null
  fatTarget: number | null
  fiberTarget: number | null
  sugarLimit: number | null
  sodiumLimit: number | null
  lowSugarWeekdays: boolean
  weekdaySugarLimit: number | null
  /** When on, today's calorie target includes imported active calories. */
  addActiveCalories: boolean
  usdaApiKey: string
  updatedAt: number
}

export type Workout = {
  type: string
  minutes: number
  kcal: number | null
}

export type DayActivity = {
  date: string
  activeKcal: number | null
  restingKcal: number | null
  steps: number | null
  weightKg: number | null
  workouts: Workout[]
  updatedAt: number
}

export type DayNote = {
  date: string
  creatineTaken: boolean
}

export type LiftGear = 'barbell' | 'dumbbell' | 'bodyweight' | 'machine'

export type LiftTemplateExercise = {
  id: string
  name: string
  sets: number
  repMin: number
  repMax: number
  gear: LiftGear
}

export type LiftTemplate = {
  id: string
  name: string
  sort: number
  exercises: LiftTemplateExercise[]
  updatedAt: number
}

export type LiftSet = {
  id: string
  weightLb: number | null
  reps: number | null
  done: boolean
}

export type LiftExercise = {
  id: string
  name: string
  setsTarget: number
  repMin: number
  repMax: number
  gear: LiftGear
  sets: LiftSet[]
}

export type LiftSession = {
  id: string
  date: string
  templateId: string | null
  name: string
  notes: string
  exercises: LiftExercise[]
  createdAt: number
  updatedAt: number
}

export type MealComboItem = {
  foodId: string
  name: string
  quantity: number
  unit: LogUnit
}

export type MealCombo = {
  id: string
  name: string
  meal: Meal | null
  items: MealComboItem[]
  createdAt: number
  updatedAt: number
}

export type PlateMeta = {
  id: 'app'
  lastBackupAt: number | null
}

export type SafetySnapshot = {
  id: 'pre-import'
  savedAt: number
  backup: BackupFile
}

export type BackupFile = {
  app: 'plate'
  version: 1 | 2 | 3
  exportedAt: string
  foods: Food[]
  entries: LogEntry[]
  settings: Settings
  days: DayNote[]
  activity?: DayActivity[]
  strengthTemplates?: LiftTemplate[]
  strengthSessions?: LiftSession[]
  /** Absent on backups exported before combos existed. Import keeps the phone's combos in that case. */
  mealCombos?: MealCombo[]
}
