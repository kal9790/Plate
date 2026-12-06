import { describe, expect, it } from 'vitest'
import { parseBackup, serializeBackup } from '../lib/backup'
import { DEFAULT_SETTINGS } from '../lib/settings'
import type { BackupFile, Nutrients } from '../lib/types'

const nutrients: Nutrients = {
  calories: 100,
  protein: 10,
  carbs: 8,
  fat: 3,
  saturatedFat: 1,
  fiber: 2,
  sugar: 4,
  addedSugar: null,
  sodium: 50,
}

describe('backup', () => {
  it('round-trips a backup and fills missing optional nutrition fields', () => {
    const backup: BackupFile = {
      app: 'plate',
      version: 1,
      exportedAt: '2026-11-15T00:00:00.000Z',
      foods: [],
      entries: [
        {
          id: 'e1',
          date: '2026-11-15',
          meal: 'breakfast',
          foodId: 'f1',
          name: 'Oats',
          brand: '',
          quantity: 60,
          unit: 'g',
          servingLabel: 'serving',
          gramsPerServing: null,
          nutrients,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      settings: { ...DEFAULT_SETTINGS, usdaApiKey: 'my-key', calorieTarget: null },
      days: [{ date: '2026-11-15', creatineTaken: true }],
    }
    const parsed = parseBackup(serializeBackup(backup))
    expect(parsed.entries[0]?.nutrients.protein).toBe(10)
    expect(parsed.entries[0]?.nutrients.addedSugar).toBeNull()
    expect(parsed.settings.usdaApiKey).toBe('my-key')
    expect(parsed.settings.calorieTarget).toBeNull()
    expect(parsed.days[0]?.creatineTaken).toBe(true)
    expect(parsed.version).toBe(1)
    expect(parsed.strengthSessions).toEqual([])
  })

  it('round-trips a version 2 workout and still reads a version 1 file', () => {
    const backup: BackupFile = {
      app: 'plate',
      version: 2,
      exportedAt: '2026-11-18T00:00:00.000Z',
      foods: [],
      entries: [],
      settings: DEFAULT_SETTINGS,
      days: [{ date: '2026-11-18', creatineTaken: false }],
      activity: [
        {
          date: '2026-11-18',
          activeKcal: 400,
          restingKcal: null,
          steps: 1000,
          weightKg: null,
          workouts: [],
          updatedAt: 1,
        },
      ],
      strengthTemplates: [
        {
          id: 'push',
          name: 'Push',
          sort: 0,
          updatedAt: 1,
          exercises: [{ id: 'bench', name: 'Barbell bench press', sets: 4, repMin: 6, repMax: 8, gear: 'barbell' }],
        },
      ],
      strengthSessions: [
        {
          id: 's1',
          date: '2026-11-18',
          templateId: 'push',
          name: 'Push',
          notes: 'solid',
          createdAt: 1,
          updatedAt: 1,
          exercises: [
            {
              id: 'e1',
              name: 'Barbell bench press',
              setsTarget: 4,
              repMin: 6,
              repMax: 8,
              gear: 'barbell',
              sets: [{ id: 'set1', weightLb: 135, reps: 8, done: true }],
            },
          ],
        },
      ],
    }
    const parsed = parseBackup(serializeBackup(backup))
    expect(parsed.version).toBe(2)
    expect(parsed.activity?.[0]?.activeKcal).toBe(400)
    expect(parsed.strengthSessions?.[0]?.notes).toBe('solid')
    expect(parsed.strengthSessions?.[0]?.exercises[0]?.sets[0]?.weightLb).toBe(135)
    expect(parsed.days[0]?.creatineTaken).toBe(false)
    const older = parseBackup(
      JSON.stringify({
        app: 'plate',
        version: 1,
        foods: [{ id: 'f1', name: 'Apple', per100g: { calories: 52, protein: 0.3 } }],
        entries: [],
        days: [],
        settings: {},
      }),
    )
    expect(older.version).toBe(1)
    expect(older.foods[0]?.name).toBe('Apple')
    expect(older.strengthSessions).toEqual([])
    expect(older.strengthTemplates).toEqual([])
  })

  it('rejects a file that is not a Plate backup', () => {
    expect(() => parseBackup('{"hello":1}')).toThrow(/isn't a Plate backup/)
    expect(() => parseBackup('not json')).toThrow(/not valid JSON/)
  })

  it('accepts a minimal food and rejects a broken entry', () => {
    const parsed = parseBackup(
      JSON.stringify({
        app: 'plate',
        version: 1,
        foods: [{ id: 'f1', name: 'Apple', per100g: { calories: 52, protein: 0.3 } }],
        entries: [],
        days: [],
        settings: {},
      }),
    )
    expect(parsed.foods[0]?.per100g?.calories).toBe(52)
    expect(parsed.foods[0]?.per100g?.sodium).toBe(0)
    expect(parsed.settings.proteinMin).toBe(50)
    expect(() =>
      parseBackup(
        JSON.stringify({
          app: 'plate',
          version: 1,
          foods: [],
          entries: [{ id: 'e', name: 'Nope', date: 'yesterday', meal: 'breakfast', nutrients }],
          days: [],
        }),
      ),
    ).toThrow(/bad date/)
  })
})
