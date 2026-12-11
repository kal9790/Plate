import { isAbortError, throwIfAborted, withTimeout } from './abort'
import { LookupError } from './errors'
import { newId } from './ids'
import { asNumber, asText, tidyName } from './numbers'
import type { Food, Nutrients } from './types'

const SEARCH_HOSTS = ['us.openfoodfacts.org', 'world.openfoodfacts.org']
const SEARCH_FIELDS = 'code,product_name,brands,serving_size,serving_quantity,nutriments'

const offCache = new Map<string, Food[]>()

export function clearOffCache(): void {
  offCache.clear()
}

export function parseServingGrams(servingSize: string, servingQuantity: unknown): number | null {
  const matches = [...servingSize.matchAll(/(\d+(?:\.\d+)?)\s*g(?:rams)?\b/gi)]
  const last = matches.at(-1)
  if (last?.[1]) {
    const grams = Number(last[1])
    if (Number.isFinite(grams) && grams > 0 && grams <= 5000) return grams
  }
  if (/\bml\b/i.test(servingSize)) return null
  const quantity = asNumber(servingQuantity)
  if (quantity != null && quantity > 0 && quantity <= 2000 && /\bg\b/i.test(servingSize)) return quantity
  return null
}

function nutrientsFromOff(nutriments: Record<string, unknown>, suffix: '100g' | 'serving'): Nutrients | null {
  const caloriesDirect = asNumber(nutriments[`energy-kcal_${suffix}`])
  const kilojoules = asNumber(nutriments[`energy-kj_${suffix}`]) ?? asNumber(nutriments[`energy_${suffix}`])
  const calories = caloriesDirect ?? (kilojoules == null ? null : kilojoules / 4.184)
  const protein = asNumber(nutriments[`proteins_${suffix}`])
  const carbs = asNumber(nutriments[`carbohydrates_${suffix}`])
  const fat = asNumber(nutriments[`fat_${suffix}`])
  const saturatedFat = asNumber(nutriments[`saturated-fat_${suffix}`])
  const fiber = asNumber(nutriments[`fiber_${suffix}`])
  const sugar = asNumber(nutriments[`sugars_${suffix}`])
  const addedSugar = asNumber(nutriments[`added-sugars_${suffix}`])
  let sodiumGrams = asNumber(nutriments[`sodium_${suffix}`])
  if (sodiumGrams == null) {
    const salt = asNumber(nutriments[`salt_${suffix}`])
    if (salt != null) sodiumGrams = salt / 2.5
  }
  const present = [calories, protein, carbs, fat, saturatedFat, fiber, sugar, sodiumGrams, addedSugar]
  if (present.every((value) => value == null)) return null
  return {
    calories: calories ?? 0,
    protein: protein ?? 0,
    carbs: carbs ?? 0,
    fat: fat ?? 0,
    saturatedFat: saturatedFat ?? 0,
    fiber: fiber ?? 0,
    sugar: sugar ?? 0,
    addedSugar,
    sodium: sodiumGrams == null ? 0 : sodiumGrams * 1000,
  }
}

export function foodFromOffProduct(product: Record<string, unknown>, barcodeFallback?: string): Food | null {
  const name = tidyName(asText(product.product_name) || asText(product.product_name_en))
  if (!name) return null
  const nutriments =
    product.nutriments && typeof product.nutriments === 'object'
      ? (product.nutriments as Record<string, unknown>)
      : {}
  const per100g = nutrientsFromOff(nutriments, '100g')
  const perServing = nutrientsFromOff(nutriments, 'serving')
  const servingSize = asText(product.serving_size)
  const servingGrams = parseServingGrams(servingSize, product.serving_quantity)
  const code = asText(product.code) || barcodeFallback || ''
  const now = Date.now()
  const id = newId()
  return {
    id,
    name,
    brand: asText(product.brands),
    barcode: code || null,
    source: 'open-food-facts',
    externalId: code || null,
    sourceKey: code ? `off:${code}` : `off:${id}`,
    per100g,
    perServing,
    servingGrams,
    servingLabel: servingLabelFrom(servingSize),
    favorite: false,
    lastUsedAt: null,
    lastQuantity: null,
    lastUnit: null,
    createdAt: now,
    updatedAt: now,
  }
}

function servingLabelFrom(servingSize: string): string {
  if (!servingSize) return 'serving'
  const withoutWeight = servingSize.replace(/\([^)]*\bg\b[^)]*\)/gi, '').replace(/\d+(?:\.\d+)?\s*g\b/gi, '').trim()
  const words = withoutWeight.replace(/^[\d./\s]+/, '').replace(/[,.].*$/, '').trim()
  if (!words || words.length > 24) return 'serving'
  return words
}

export function foodsFromOffSearch(payload: unknown): Food[] {
  if (!payload || typeof payload !== 'object') return []
  const products = (payload as { products?: unknown }).products
  if (!Array.isArray(products)) return []
  const foods: Food[] = []
  for (const product of products) {
    if (!product || typeof product !== 'object') continue
    const food = foodFromOffProduct(product as Record<string, unknown>)
    if (food) foods.push(food)
  }
  return foods
}

export async function searchOpenFoodFacts(query: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<Food[]> {
  throwIfAborted(signal)
  const key = query.trim().toLowerCase()
  const cached = offCache.get(key)
  if (cached) return cached.map(cloneFood)
  let lastError: LookupError | null = null
  for (const host of SEARCH_HOSTS) {
    throwIfAborted(signal)
    try {
      const foods = await searchHost(host, query, fetchImpl, signal)
      if (foods.length > 0 || host === SEARCH_HOSTS.at(-1)) {
        remember(offCache, key, foods)
        return foods.map(cloneFood)
      }
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) throw isAbortError(error) ? error : new DOMException('The operation was aborted.', 'AbortError')
      lastError = error instanceof LookupError ? error : new LookupError('Open Food Facts did not respond.')
    }
  }
  if (lastError) throw lastError
  return []
}

async function searchHost(host: string, query: string, fetchImpl: typeof fetch, signal?: AbortSignal): Promise<Food[]> {
  const url = new URL(`https://${host}/cgi/search.pl`)
  url.searchParams.set('search_terms', query)
  url.searchParams.set('search_simple', '1')
  url.searchParams.set('action', 'process')
  url.searchParams.set('json', '1')
  url.searchParams.set('page_size', '12')
  url.searchParams.set('fields', SEARCH_FIELDS)
  let response: Response
  try {
    response = await fetchImpl(url.toString(), { signal: withTimeout(signal, 12000) })
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) throw isAbortError(error) ? error : new DOMException('The operation was aborted.', 'AbortError')
    throw new LookupError('Open Food Facts did not respond. Check your connection.')
  }
  if (!response.ok) {
    throw new LookupError(`Open Food Facts returned an error (${response.status}).`, response.status)
  }
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new LookupError('Open Food Facts returned something Plate could not read.')
  }
  return foodsFromOffSearch(payload)
}

function remember(cache: Map<string, Food[]>, key: string, foods: Food[]) {
  if (cache.size > 40) {
    const first = cache.keys().next().value
    if (first) cache.delete(first)
  }
  cache.set(key, foods)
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
