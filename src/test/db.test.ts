import { afterEach, describe, expect, it } from 'vitest'
import {
  clearAll,
  closeDb,
  deleteEntry,
  exportData,
  getActivity,
  getAllFoods,
  getDay,
  getEntriesByDate,
  getFood,
  getSettings,
  getStrengthSessions,
  getStrengthTemplates,
  importData,
  putActivity,
  putDay,
  putEntries,
  putEntry,
  putFood,
  putSettings,
  putStrengthSession,
} from '../lib/db'
import { buildEntry } from '../lib/foods'
import { DEFAULT_SETTINGS } from '../lib/settings'
import type { Food, LiftSession, Nutrients } from '../lib/types'

const per100g: Nutrients = {
  calories: 165,
  protein: 31,
  carbs: 0,
  fat: 3.6,
  saturatedFat: 1,
  fiber: 0,
  sugar: 0,
  addedSugar: null,
  sodium: 74,
}

function chicken(): Food {
  return {
    id: 'chicken',
    name: 'Chicken breast',
    brand: '',
    barcode: '012345678905',
    source: 'custom',
    externalId: null,
    sourceKey: 'custom:chicken',
    per100g,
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

afterEach(async () => {
  await closeDb()
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('plate')
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => resolve()
  })
})

describe('storage', () => {
  it('saves a food, logs it, edits the entry, and deletes it', async () => {
    const food = chicken()
    await putFood(food)
    expect((await getFood('chicken'))?.barcode).toBe('012345678905')
    const entry = buildEntry(food, { date: '2026-11-15', meal: 'lunch', quantity: 180, unit: 'g' }, 10)
    expect(entry).not.toBeNull()
    if (!entry) return
    expect(entry.nutrients.protein).toBeCloseTo(55.8)
    expect(entry.nutrients.saturatedFat).toBeCloseTo(1.8)
    await putEntry(entry)
    const updated = { ...entry, quantity: 100, nutrients: { ...entry.nutrients, protein: 31 } }
    await putEntry(updated)
    expect((await getEntriesByDate('2026-11-15'))[0]?.quantity).toBe(100)
    await deleteEntry(entry.id)
    expect(await getEntriesByDate('2026-11-15')).toEqual([])
  })

  it('stores settings and the creatine check', async () => {
    await putSettings({ ...DEFAULT_SETTINGS, proteinMin: 160, calorieTarget: 2200, usdaApiKey: 'abc' })
    const settings = await getSettings()
    expect(settings.proteinMin).toBe(160)
    expect(settings.calorieTarget).toBe(2200)
    expect(settings.usdaApiKey).toBe('abc')
    expect(settings.satFatLimit).toBe(20)
    await putDay({ date: '2026-11-15', creatineTaken: true })
    expect((await getDay('2026-11-15'))?.creatineTaken).toBe(true)
  })

  it('replaces every store on import and can wipe the phone', async () => {
    await putFood(chicken())
    await putDay({ date: '2026-11-14', creatineTaken: true })
    const backup = await exportData()
    expect(backup.foods).toHaveLength(1)
    await putFood({ ...chicken(), id: 'other', sourceKey: 'custom:other', barcode: null, name: 'Other' })
    await importData(backup)
    const foods = await getAllFoods()
    expect(foods.map((food) => food.id)).toEqual(['chicken'])
    expect((await getDay('2026-11-14'))?.creatineTaken).toBe(true)
    await clearAll()
    expect(await getAllFoods()).toEqual([])
    expect((await getSettings()).proteinMin).toBe(50)
  })

  it('keeps a version 1 food log and stores activity beside it', async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('plate', 1)
      request.onupgradeneeded = () => {
        const database = request.result
        const foods = database.createObjectStore('foods', { keyPath: 'id' })
        foods.createIndex('by-barcode', 'barcode')
        foods.createIndex('by-source', 'sourceKey')
        const entries = database.createObjectStore('entries', { keyPath: 'id' })
        entries.createIndex('by-date', 'date')
        database.createObjectStore('settings', { keyPath: 'id' })
        database.createObjectStore('days', { keyPath: 'date' })
      }
      request.onsuccess = () => {
        const database = request.result
        const tx = database.transaction('foods', 'readwrite')
        tx.objectStore('foods').put({ id: 'keep', name: 'Oats' })
        tx.oncomplete = () => {
          database.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
      request.onerror = () => reject(request.error)
    })
    expect((await getAllFoods()).map((food) => food.name)).toContain('Oats')
    await putActivity({
      date: '2026-11-18',
      activeKcal: 400,
      restingKcal: null,
      steps: 1000,
      weightKg: 80,
      workouts: [],
      updatedAt: 1,
    })
    expect((await getActivity('2026-11-18'))?.activeKcal).toBe(400)
    const templates = await getStrengthTemplates()
    expect(templates.map((item) => item.name)).toEqual(['Push', 'Pull', 'Legs'])
    const session: LiftSession = {
      id: 'push-day',
      date: '2026-11-18',
      templateId: 'push',
      name: 'Push',
      notes: '',
      exercises: [],
      createdAt: 2,
      updatedAt: 2,
    }
    await putStrengthSession(session)
    expect((await getActivity('2026-11-18'))?.activeKcal).toBe(400)
    const backup = await exportData()
    expect(backup.version).toBe(3)
    expect(backup.mealCombos).toEqual([])
    expect(backup.activity?.[0]?.steps).toBe(1000)
    expect(backup.strengthSessions?.map((item) => item.id)).toEqual(['push-day'])
    expect((await getAllFoods()).some((food) => food.id === 'keep')).toBe(true)
    await importData({ ...backup, strengthSessions: [], foods: backup.foods, activity: backup.activity })
    expect(await getStrengthSessions()).toEqual([])
    expect((await getActivity('2026-11-18'))?.steps).toBe(1000)
    expect((await getAllFoods()).some((food) => food.id === 'keep')).toBe(true)
    const older = { ...backup, version: 1 as const, strengthTemplates: undefined, strengthSessions: undefined }
    await importData(older)
    expect(await getStrengthSessions()).toEqual([])
    expect((await getStrengthTemplates()).map((item) => item.name)).toEqual(['Push', 'Pull', 'Legs'])
    expect((await getAllFoods()).some((food) => food.id === 'keep')).toBe(true)
  })

  it('copies several entries in one write', async () => {
    const food = chicken()
    const first = buildEntry(food, { date: '2026-11-15', meal: 'dinner', quantity: 100, unit: 'g' }, 1)
    const second = buildEntry(food, { date: '2026-11-15', meal: 'dinner', quantity: 50, unit: 'g' }, 2)
    if (!first || !second) throw new Error('expected entries')
    await putEntries([first, second])
    const entries = await getEntriesByDate('2026-11-15')
    expect(entries).toHaveLength(2)
    expect(entries.reduce((sum, entry) => sum + entry.nutrients.protein, 0)).toBeCloseTo(46.5)
  })
})
