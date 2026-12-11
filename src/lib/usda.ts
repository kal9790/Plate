import { isAbortError, throwIfAborted, withTimeout } from './abort'
import { LookupError } from './errors'
import { newId } from './ids'
import { asNumber, tidyName } from './numbers'
import type { Food, Nutrients } from './types'

type UsdaNutrient = {
  nutrientId?: unknown
  nutrientNumber?: unknown
  nutrientName?: unknown
  value?: unknown
  unitName?: unknown
}

type UsdaFood = {
  fdcId?: unknown
  description?: unknown
  dataType?: unknown
  foodNutrients?: unknown
  brandName?: unknown
  brandOwner?: unknown
}

const usdaCache = new Map<string, Food[]>()

export function clearUsdaCache(): void {
  usdaCache.clear()
}

function pickNutrient(nutrients: UsdaNutrient[], ids: number[], numbers: string[]): { value: number; unit: string } | null {
  for (const id of ids) {
    const found = nutrients.find((item) => item.nutrientId === id && asNumber(item.value) != null)
    const value = found ? asNumber(found.value) : null
    if (found && value != null) return { value, unit: String(found.unitName ?? '') }
  }
  for (const number of numbers) {
    const found = nutrients.find((item) => String(item.nutrientNumber) === number && asNumber(item.value) != null)
    const value = found ? asNumber(found.value) : null
    if (found && value != null) return { value, unit: String(found.unitName ?? '') }
  }
  return null
}

function energyKcal(nutrients: UsdaNutrient[]): number | null {
  const kcal = pickNutrient(nutrients, [1008, 2047, 2048], ['208', '957', '958'])
  if (kcal && !/kj/i.test(kcal.unit)) return kcal.value
  const kj = pickNutrient(nutrients, [1062, 2047], ['268'])
  if (kj && /kj/i.test(kj.unit)) return kj.value / 4.184
  return kcal?.value ?? null
}

export function nutrientsFromUsda(foodNutrients: UsdaNutrient[]): Nutrients | null {
  const calories = energyKcal(foodNutrients)
  const protein = pickNutrient(foodNutrients, [1003], ['203'])?.value ?? null
  const carbs = pickNutrient(foodNutrients, [1005], ['205'])?.value ?? null
  const fat = pickNutrient(foodNutrients, [1004], ['204'])?.value ?? null
  const saturatedFat = pickNutrient(foodNutrients, [1258], ['606'])?.value ?? null
  const fiber = pickNutrient(foodNutrients, [1079], ['291'])?.value ?? null
  const sugar = pickNutrient(foodNutrients, [2000, 1063], ['269', '269.3'])?.value ?? null
  const added = pickNutrient(foodNutrients, [1235], ['539'])
  const sodium = pickNutrient(foodNutrients, [1093], ['307'])
  const present = [calories, protein, carbs, fat, saturatedFat, fiber, sugar, sodium?.value ?? null, added?.value ?? null]
  if (present.every((value) => value == null)) return null
  let sodiumMg = sodium?.value ?? 0
  if (sodium && /^g/i.test(sodium.unit)) sodiumMg = sodium.value * 1000
  return {
    calories: calories ?? 0,
    protein: protein ?? 0,
    carbs: carbs ?? 0,
    fat: fat ?? 0,
    saturatedFat: saturatedFat ?? 0,
    fiber: fiber ?? 0,
    sugar: sugar ?? 0,
    addedSugar: added ? added.value : null,
    sodium: sodiumMg,
  }
}

export function foodFromUsda(record: UsdaFood): Food | null {
  const name = tidyName(typeof record.description === 'string' ? record.description : '')
  const idNumber = asNumber(record.fdcId)
  if (!name || idNumber == null) return null
  const nutrients = Array.isArray(record.foodNutrients) ? nutrientsFromUsda(record.foodNutrients as UsdaNutrient[]) : null
  const now = Date.now()
  const externalId = String(idNumber)
  const brand = tidyName(
    [record.brandName, record.brandOwner].filter((item) => typeof item === 'string').join(' · '),
  )
  return {
    id: newId(),
    name,
    brand,
    barcode: null,
    source: 'usda',
    externalId,
    sourceKey: `usda:${externalId}`,
    per100g: nutrients,
    perServing: null,
    servingGrams: null,
    servingLabel: 'serving',
    favorite: false,
    lastUsedAt: null,
    lastQuantity: null,
    lastUnit: null,
    createdAt: now,
    updatedAt: now,
  }
}

function scoreDescription(description: string, query: string): number {
  const hay = description.toLowerCase()
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  let score = 0
  if (hay.includes(query.toLowerCase())) score += 5
  for (const token of tokens) {
    if (hay.includes(token)) score += 2
    else score -= 3
  }
  return score
}

export function rankUsdaFoods(foods: Food[], query: string): Food[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  const scored = foods.map((food) => ({ food, score: scoreDescription(food.name, query) }))
  const strong = scored.filter((item) => item.score >= tokens.length * 2)
  const chosen = strong.length > 0 ? strong : scored
  return chosen.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name)).map((item) => item.food)
}

export function usdaDataTypeLabel(name: string): string {
  if (/foundation/i.test(name)) return 'USDA Foundation'
  if (/legacy/i.test(name)) return 'USDA SR Legacy'
  if (/survey|fndds/i.test(name)) return 'USDA survey'
  return 'USDA'
}

export async function searchUsda(query: string, apiKey: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<Food[]> {
  throwIfAborted(signal)
  const key = `${apiKey}::${query.trim().toLowerCase()}`
  const cached = usdaCache.get(key)
  if (cached) return cached.map(cloneFood)

  const url = new URL('https://api.nal.usda.gov/fdc/v1/foods/search')
  url.searchParams.set('api_key', apiKey)
  url.searchParams.set('query', query)
  url.searchParams.set('pageSize', '8')
  for (const dataType of ['Foundation', 'SR Legacy', 'Survey (FNDDS)']) {
    url.searchParams.append('dataType', dataType)
  }

  let response: Response
  try {
    response = await fetchImpl(url.toString(), { signal: withTimeout(signal, 12000) })
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) throw isAbortError(error) ? error : new DOMException('The operation was aborted.', 'AbortError')
    throw new LookupError('USDA did not respond. Check your connection.')
  }
  if (response.status === 429) {
    throw new LookupError(
      'USDA is rate-limiting requests. Wait a little, or paste your own free key in Settings.',
      429,
    )
  }
  if (response.status === 401 || response.status === 403) {
    throw new LookupError('That USDA key was rejected. Check it in Settings.', response.status)
  }
  if (!response.ok) {
    throw new LookupError(`USDA returned an error (${response.status}).`, response.status)
  }
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new LookupError('USDA returned something Plate could not read.')
  }
  const records = payload && typeof payload === 'object' ? (payload as { foods?: unknown }).foods : null
  const foods: Food[] = []
  if (Array.isArray(records)) {
    for (const record of records) {
      if (!record || typeof record !== 'object') continue
      const food = foodFromUsda(record as UsdaFood)
      if (!food) continue
      const dataType = (record as UsdaFood).dataType
      if (typeof dataType === 'string' && dataType && food.brand === '') {
        food.brand = usdaDataTypeLabel(dataType)
      }
      foods.push(food)
    }
  }
  const ranked = rankUsdaFoods(foods, query).slice(0, 8)
  if (usdaCache.size > 40) {
    const first = usdaCache.keys().next().value
    if (first) usdaCache.delete(first)
  }
  usdaCache.set(key, ranked)
  return ranked.map(cloneFood)
}

function cloneFood(food: Food): Food {
  return {
    ...food,
    id: newId(),
    per100g: food.per100g ? { ...food.per100g } : null,
    perServing: food.perServing ? { ...food.perServing } : null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}
