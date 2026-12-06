import { LookupError } from './errors'
import { foodFromOffProduct } from './openFoodFacts'
import type { Food } from './types'

export function normalizeBarcode(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const compact = trimmed.replace(/\s+/g, '')
  const digits = compact.replace(/\D/g, '')
  if (digits.length >= 6 && digits.length === compact.length) return digits
  return compact
}

export function barcodeVariants(code: string): string[] {
  const normalized = normalizeBarcode(code)
  if (!normalized) return []
  const variants = [normalized]
  if (/^\d+$/.test(normalized)) {
    if (normalized.length === 12) variants.push(`0${normalized}`)
    if (normalized.length === 13 && normalized.startsWith('0')) variants.push(normalized.slice(1))
  }
  return [...new Set(variants)]
}

export function findFoodByBarcode(foods: Food[], raw: string): Food | undefined {
  const variants = new Set(barcodeVariants(raw))
  if (variants.size === 0) return undefined
  return foods.find((food) => food.barcode != null && variants.has(food.barcode))
}

const PRODUCT_HOSTS = ['world.openfoodfacts.org', 'us.openfoodfacts.org']

export type BarcodeHit =
  | { status: 'saved'; food: Food }
  | { status: 'found'; food: Food }
  | { status: 'missing'; code: string }

export async function resolveBarcode(
  raw: string,
  foods: Food[],
  fetchImpl: typeof fetch = fetch,
): Promise<BarcodeHit> {
  const code = normalizeBarcode(raw)
  if (!code) throw new LookupError('Enter a barcode.')
  const saved = findFoodByBarcode(foods, code)
  if (saved) return { status: 'saved', food: saved }

  const variants = barcodeVariants(code)
  let sawNotFound = false
  let lastError: LookupError | null = null

  for (const variant of variants) {
    for (const host of PRODUCT_HOSTS) {
      try {
        const food = await fetchOffProduct(host, variant, fetchImpl)
        if (food) return { status: 'found', food }
        sawNotFound = true
      } catch (error) {
        lastError = error instanceof LookupError ? error : new LookupError('Open Food Facts did not respond.')
      }
    }
  }

  if (!sawNotFound && lastError) throw lastError
  return { status: 'missing', code: variants[0] ?? code }
}

async function fetchOffProduct(host: string, code: string, fetchImpl: typeof fetch): Promise<Food | null> {
  const url = new URL(`https://${host}/api/v2/product/${encodeURIComponent(code)}.json`)
  url.searchParams.set('fields', 'code,product_name,brands,serving_size,serving_quantity,nutriments,status')
  let response: Response
  try {
    response = await fetchImpl(url.toString(), { signal: AbortSignal.timeout(12000) })
  } catch {
    throw new LookupError('Open Food Facts did not respond. Check your connection.')
  }
  if (response.status === 404) return null
  if (!response.ok) {
    throw new LookupError(`Open Food Facts returned an error (${response.status}).`, response.status)
  }
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new LookupError('Open Food Facts returned something Plate could not read.')
  }
  if (!payload || typeof payload !== 'object') return null
  const record = payload as { status?: unknown; product?: unknown }
  if (record.status === 0 || !record.product || typeof record.product !== 'object') return null
  return foodFromOffProduct(record.product as Record<string, unknown>, code)
}
