import { describe, expect, it, vi } from 'vitest'
import { barcodeVariants, normalizeBarcode, resolveBarcode } from '../lib/barcode'
import { foodFromOffProduct, foodsFromOffSearch, parseServingGrams } from '../lib/openFoodFacts'
import { foodFromUsda, nutrientsFromUsda, rankUsdaFoods } from '../lib/usda'
import type { Food } from '../lib/types'

describe('food parsers', () => {
  it('reads Open Food Facts sodium as grams and a parenthetical serving weight', () => {
    expect(parseServingGrams('1 serving (170 g)', 170)).toBe(170)
    expect(parseServingGrams('1 bar (40 g)', 1)).toBe(40)
    expect(parseServingGrams('240 ml', 240)).toBeNull()
    const food = foodFromOffProduct({
      code: '0894700010137',
      product_name: 'NONFAT GREEK YOGURT',
      brands: 'Chobani',
      serving_size: '1 container (170 g)',
      serving_quantity: 170,
      nutriments: {
        'energy-kcal_100g': 52.9,
        proteins_100g: '9.5',
        carbohydrates_100g: 4,
        fat_100g: 0,
        'saturated-fat_100g': 0,
        fiber_100g: 0,
        sugars_100g: 3.5,
        'added-sugars_100g': 0,
        sodium_100g: 0.035,
        'energy-kcal_serving': 90,
        proteins_serving: 16.1,
      },
    })
    expect(food?.name).toBe('Nonfat Greek Yogurt')
    expect(food?.servingGrams).toBe(170)
    expect(food?.servingLabel).toBe('container')
    expect(food?.per100g?.sodium).toBeCloseTo(35)
    expect(food?.per100g?.protein).toBeCloseTo(9.5)
    expect(food?.per100g?.addedSugar).toBe(0)
    expect(food?.perServing?.calories).toBeCloseTo(90)
    expect(food?.barcode).toBe('0894700010137')
  })

  it('falls back to salt and kilojoules, and skips nameless products', () => {
    const food = foodFromOffProduct({
      product_name: 'Oats',
      nutriments: { 'energy-kj_100g': 1500, salt_100g: 1 },
    })
    expect(food?.per100g?.calories).toBeCloseTo(1500 / 4.184)
    expect(food?.per100g?.sodium).toBeCloseTo(400)
    expect(foodFromOffProduct({ nutriments: { proteins_100g: 1 } })).toBeNull()
    expect(foodsFromOffSearch({ products: [{ product_name: 'Apple', nutriments: { 'energy-kcal_100g': 52 } }] })).toHaveLength(1)
  })

  it('maps USDA nutrient ids, including the Atwater energy fallback', () => {
    const nutrients = nutrientsFromUsda([
      { nutrientId: 2047, nutrientNumber: '957', nutrientName: 'Energy (Atwater General Factors)', value: 100, unitName: 'KCAL' },
      { nutrientId: 1003, nutrientNumber: '203', value: 16.4, unitName: 'G' },
      { nutrientId: 1004, nutrientNumber: '204', value: 2.46, unitName: 'G' },
      { nutrientId: 1005, nutrientNumber: '205', value: 3.1, unitName: 'G' },
      { nutrientId: 1258, nutrientNumber: '606', value: 0.703, unitName: 'G' },
      { nutrientId: 1079, nutrientNumber: '291', value: 0, unitName: 'G' },
      { nutrientId: 2000, nutrientNumber: '269', value: 1.1, unitName: 'G' },
      { nutrientId: 1093, nutrientNumber: '307', value: 70, unitName: 'MG' },
    ])
    expect(nutrients?.calories).toBe(100)
    expect(nutrients?.protein).toBeCloseTo(16.4)
    expect(nutrients?.saturatedFat).toBeCloseTo(0.703)
    expect(nutrients?.sodium).toBe(70)
    expect(nutrients?.addedSugar).toBeNull()

    const sodiumGrams = nutrientsFromUsda([{ nutrientId: 1093, value: 0.07, unitName: 'G' }])
    expect(sodiumGrams?.sodium).toBeCloseTo(70)
  })

  it('prefers USDA foods whose names actually contain the query', () => {
    const foods = [
      draft('Rolls, dinner, oat bran'),
      draft('Oats, whole grain, rolled, old fashioned'),
      draft('Oat milk'),
    ]
    const ranked = rankUsdaFoods(foods, 'rolled oats')
    expect(ranked[0]?.name).toContain('rolled')
    expect(ranked.some((food) => food.name === 'Oat milk')).toBe(false)
  })

  it('builds a USDA food from a search record', () => {
    const food = foodFromUsda({
      fdcId: 173944,
      description: 'Bananas, raw',
      dataType: 'SR Legacy',
      foodNutrients: [
        { nutrientId: 1008, value: 89, unitName: 'KCAL' },
        { nutrientId: 1003, value: 1.09, unitName: 'G' },
      ],
    })
    expect(food?.sourceKey).toBe('usda:173944')
    expect(food?.per100g?.calories).toBe(89)
    expect(food?.perServing).toBeNull()
  })

  it('normalizes barcodes and checks saved foods before the network', async () => {
    expect(normalizeBarcode(' 0 123456 78905 ')).toBe('012345678905')
    expect(barcodeVariants('123456789012')).toEqual(['123456789012', '0123456789012'])
    expect(barcodeVariants('0123456789012')).toEqual(['0123456789012', '123456789012'])
    const saved = draft('Saved bar')
    saved.barcode = '111'
    const fetchImpl = vi.fn<typeof fetch>()
    const hit = await resolveBarcode('111', [saved], fetchImpl)
    expect(hit.status).toBe('saved')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reads a found product and reports a real miss', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = String(input)
      if (url.includes('world.openfoodfacts.org')) {
        return new Response(JSON.stringify({ status: 0 }), { status: 200 })
      }
      return new Response(
        JSON.stringify({
          status: 1,
          product: {
            code: '222',
            product_name: 'Test bar',
            nutriments: { 'energy-kcal_100g': 200, proteins_100g: 10 },
          },
        }),
        { status: 200 },
      )
    })
    const found = await resolveBarcode('222', [], fetchImpl)
    expect(found.status).toBe('found')
    if (found.status === 'found') expect(found.food.per100g?.protein).toBe(10)

    const missingFetch = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ status: 0 }), { status: 200 }))
    const missing = await resolveBarcode('333', [], missingFetch)
    expect(missing).toEqual({ status: 'missing', code: '333' })
  })
})

function draft(name: string): Food {
  return {
    id: name,
    name,
    brand: '',
    barcode: null,
    source: 'usda',
    externalId: name,
    sourceKey: `usda:${name}`,
    per100g: null,
    perServing: null,
    servingGrams: null,
    servingLabel: 'serving',
    favorite: false,
    lastUsedAt: null,
    lastQuantity: null,
    lastUnit: null,
    createdAt: 1,
    updatedAt: 1,
  }
}
