import { afterEach, describe, expect, it } from 'vitest'
import { advanceFollowingRoute, msUntilNextLocalMidnight, nextActiveDate, routeFollowsToday } from '../lib/dayRollover'
import { backupNudgeVisible, backupStatusText, calendarDaysSince } from '../lib/backupStatus'
import { canShareBackupFile, deliverBackupFile } from '../lib/shareBackup'
import { comboEntries, comboFromEntries } from '../lib/combos'
import {
  closeDb,
  deleteStrengthTemplate,
  exportData,
  getAllFoods,
  getBackupMeta,
  getFood,
  getMealCombos,
  getSafetySnapshot,
  getStrengthTemplates,
  importData,
  putEntry,
  putFood,
  putMealCombo,
  putStrengthTemplate,
  recordBackupTime,
  rememberPortions,
  restoreSafetySnapshot,
} from '../lib/db'
import { buildEntry, defaultLogAmount, foodOpenPlan, touchFood } from '../lib/foods'
import { dateRange } from '../lib/dates'
import { goalStreak, summarizeWindow, weeklyAverages, type DayPoint } from '../lib/history'
import { buildQuickEntry, isQuickFoodId, quickEntryError } from '../lib/quickAdd'
import { DEFAULT_SETTINGS, usdaKey } from '../lib/settings'
import { buildTimeline } from '../lib/timeline'
import {
  copySessionOntoDate,
  deloadSuggestion,
  exerciseHistory,
  latestCopyableSession,
  recordMarks,
} from '../lib/strength'
import { beginRest, formatRest, idleRestTimer, syncRestTimer } from '../lib/restTimer'
import { searchOpenFoodFacts } from '../lib/openFoodFacts'
import { searchUsda } from '../lib/usda'
import type { Food, LiftExercise, LiftSession, LiftSet, LogEntry, MealCombo, Nutrients } from '../lib/types'

const nutrients: Nutrients = {
  calories: 200,
  protein: 20,
  carbs: 10,
  fat: 4,
  saturatedFat: 1,
  fiber: 3,
  sugar: 2,
  addedSugar: null,
  sodium: 40,
}

function food(partial: Partial<Food> = {}): Food {
  return {
    id: 'oats',
    name: 'Oats',
    brand: '',
    barcode: null,
    source: 'custom',
    externalId: null,
    sourceKey: 'custom:oats',
    per100g: nutrients,
    perServing: null,
    servingGrams: null,
    servingLabel: 'serving',
    favorite: false,
    lastUsedAt: null,
    lastQuantity: null,
    lastUnit: null,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

function point(date: string, protein: number, saturatedFat: number, extra: Partial<DayPoint> = {}): DayPoint {
  return {
    date,
    protein,
    saturatedFat,
    calories: 2000,
    carbs: 180,
    fiber: 30,
    logged: true,
    ...extra,
  }
}

function set(weightLb: number, reps: number): LiftSet {
  return { id: `${weightLb}-${reps}`, weightLb, reps, done: true }
}

function exercise(name: string, sets: LiftSet[]): LiftExercise {
  return { id: name, name, setsTarget: sets.length, repMin: 6, repMax: 8, gear: 'barbell', sets }
}

function session(id: string, date: string, exercises: LiftExercise[]): LiftSession {
  return { id, date, templateId: 'push', name: 'Push', notes: '', exercises, createdAt: 1, updatedAt: 1 }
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

describe('backup status', () => {
  const now = new Date(2026, 11, 11, 15, 0, 0).getTime()

  it('describes never, today, and a day count', () => {
    expect(backupStatusText(null, now)).toBe('Never backed up')
    expect(backupStatusText(now, now)).toBe('Last backed up today')
    expect(backupStatusText(new Date(2026, 11, 10, 8).getTime(), now)).toBe('Last backed up 1 day ago')
    expect(backupStatusText(new Date(2026, 11, 1, 8).getTime(), now)).toBe('Last backed up 10 days ago')
    expect(calendarDaysSince(new Date(2026, 11, 4, 23).getTime(), now)).toBe(7)
  })

  it('nudges after a week and when there has never been a backup', () => {
    expect(backupNudgeVisible(null, now)).toBe(true)
    expect(backupNudgeVisible(new Date(2026, 11, 5, 12).getTime(), now)).toBe(false)
    expect(backupNudgeVisible(new Date(2026, 11, 4, 12).getTime(), now)).toBe(true)
  })
})

describe('backup delivery', () => {
  it('uses the share sheet when a file can be shared and falls back to download', async () => {
    const shared: ShareData[] = []
    const downloaded: string[] = []
    const fileNav = {
      share: async (data: ShareData) => {
        shared.push(data)
      },
      canShare: () => true,
    }
    expect(canShareBackupFile(new File(['{}'], 'plate.json', { type: 'application/json' }), fileNav)).toBe(true)
    await expect(deliverBackupFile('{}', 'plate.json', fileNav, (file) => downloaded.push(file.name))).resolves.toBe('shared')
    expect(shared[0]?.files?.[0]?.name).toBe('plate.json')
    expect(downloaded).toEqual([])

    await expect(deliverBackupFile('{}', 'plate.json', {}, (file) => downloaded.push(file.name))).resolves.toBe('downloaded')
    expect(downloaded).toEqual(['plate.json'])
  })

  it('does not download when the share sheet is cancelled', async () => {
    const downloaded: string[] = []
    const nav = {
      share: async () => {
        throw Object.assign(new Error('cancelled'), { name: 'AbortError' })
      },
      canShare: () => true,
    }
    await expect(deliverBackupFile('{}', 'plate.json', nav, (file) => downloaded.push(file.name))).resolves.toBe('cancelled')
    expect(downloaded).toEqual([])
  })
})

describe('backup safety copy', () => {
  it('records an export time and keeps it across an import', async () => {
    await putFood(food())
    const at = await recordBackupTime(1_700_000_000_000)
    expect((await getBackupMeta()).lastBackupAt).toBe(at)
    const current = await exportData()
    await importData({ ...current, foods: [{ ...food(), id: 'other', name: 'Other', sourceKey: 'custom:other' }] })
    expect((await getBackupMeta()).lastBackupAt).toBe(at)
    expect((await getAllFoods()).map((item) => item.id)).toEqual(['other'])
  })

  it('keeps a pre-import snapshot that can be restored, and preserves combos missing from older backups', async () => {
    await putFood(food())
    const entry = buildEntry(food(), { date: '2026-12-11', meal: 'breakfast', quantity: 80, unit: 'g' }, 5)
    if (!entry) throw new Error('expected entry')
    await putEntry(entry)
    const combo: MealCombo = {
      id: 'usual',
      name: 'Usual breakfast',
      meal: 'breakfast',
      items: [{ foodId: 'oats', name: 'Oats', quantity: 80, unit: 'g' }],
      createdAt: 1,
      updatedAt: 1,
    }
    await putMealCombo(combo)
    const replacement = await exportData()
    await putFood(food({ id: 'eggs', name: 'Eggs', sourceKey: 'custom:eggs' }))
    await importData({ ...replacement, foods: [food()], entries: [], mealCombos: [combo] })
    const snapshot = await getSafetySnapshot()
    expect(snapshot?.backup.foods.map((item) => item.id).sort()).toEqual(['eggs', 'oats'])
    expect((await getAllFoods()).map((item) => item.id)).toEqual(['oats'])

    await restoreSafetySnapshot()
    expect((await getAllFoods()).map((item) => item.id).sort()).toEqual(['eggs', 'oats'])
    expect((await getSafetySnapshot())?.backup.foods.map((item) => item.name)).toContain('Eggs')

    const legacy = await exportData()
    delete legacy.mealCombos
    await importData(legacy)
    expect((await getMealCombos()).map((item) => item.name)).toEqual(['Usual breakfast'])
  })
})

describe('midnight rollover', () => {
  it('advances routes that were on today and leaves a manually opened past date', () => {
    expect(routeFollowsToday('/', '2026-12-11')).toBe(true)
    expect(routeFollowsToday('/add/2026-12-11/breakfast', '2026-12-11')).toBe(true)
    expect(routeFollowsToday('/day/2026-12-10', '2026-12-11')).toBe(false)
    expect(routeFollowsToday('/history', '2026-12-11')).toBe(false)
    expect(routeFollowsToday('/entry/abc', '2026-12-11')).toBe(false)
    expect(advanceFollowingRoute('/add/2026-12-11/lunch', '2026-12-11', '2026-12-12')).toBe('/add/2026-12-12/lunch')
    expect(advanceFollowingRoute('/workout/2026-12-11', '2026-12-11', '2026-12-12')).toBe('/workout/2026-12-12')
    expect(advanceFollowingRoute('/food/abc/edit/2026-12-11/dinner', '2026-12-11', '2026-12-12')).toBe('/food/abc/edit/2026-12-12/dinner')
    expect(advanceFollowingRoute('/food/2026-12-10/2026-12-11/dinner', '2026-12-11', '2026-12-12')).toBe('/food/2026-12-10/2026-12-12/dinner')
    expect(advanceFollowingRoute('/', '2026-12-11', '2026-12-12')).toBeNull()
    expect(advanceFollowingRoute('/day/2026-12-10', '2026-12-11', '2026-12-12')).toBeNull()
    expect(advanceFollowingRoute('/history', '2026-12-11', '2026-12-12')).toBeNull()
    expect(nextActiveDate('2026-12-11', '2026-12-11', '2026-12-12')).toBe('2026-12-12')
    expect(nextActiveDate('2026-12-09', '2026-12-11', '2026-12-12')).toBe('2026-12-09')
  })

  it('waits until the next local midnight', () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 11, 22, 0, 0))).toBe(2 * 60 * 60 * 1000)
  })
})

describe('search and logging', () => {
  it('does not treat a search preview as a saved food', () => {
    const saved = food({ source: 'usda', sourceKey: 'usda:1', externalId: '1' })
    const draft = food({ id: 'new', source: 'usda', sourceKey: 'usda:2', externalId: '2' })
    expect(foodOpenPlan([saved], draft).saved).toBe(false)
    expect(foodOpenPlan([saved], { ...draft, sourceKey: 'usda:1' }).food.id).toBe('oats')
    expect(foodOpenPlan([saved], { ...draft, sourceKey: 'usda:1' }).saved).toBe(true)
  })

  it('cancels a stale search instead of returning it', async () => {
    const controller = new AbortController()
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
        })
      })
    const pending = searchOpenFoodFacts('oats', fetchImpl, controller.signal)
    const usda = searchUsda('oats', 'demo', fetchImpl, controller.signal)
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    await expect(usda).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('remembers the last portion and applies it the next time that food is logged', async () => {
    const oats = touchFood(food(), 60, 'g', 10)
    expect(defaultLogAmount(oats)).toEqual({ quantity: 60, unit: 'g' })
    await putFood(food())
    const entry = buildEntry(food(), { date: '2026-12-11', meal: 'breakfast', quantity: 75, unit: 'g' }, 4)
    if (!entry) throw new Error('expected entry')
    await putEntry(entry)
    await rememberPortions([entry], 20)
    expect(await getFood('oats')).toMatchObject({ lastQuantity: 75, lastUnit: 'g', lastUsedAt: 20 })
    expect(defaultLogAmount((await getFood('oats'))!)).toEqual({ quantity: 75, unit: 'g' })
  })

  it('logs a quick add without creating a food', () => {
    expect(quickEntryError({ calories: 0, protein: 0, saturatedFat: 0, carbs: 0, fiber: 0 })).toMatch(/calories or a macro/)
    const entry = buildQuickEntry({
      date: '2026-12-11',
      meal: 'lunch',
      label: 'Latte',
      calories: 180,
      protein: 8,
      saturatedFat: 3,
      carbs: 14,
      fiber: 0,
    })
    expect(isQuickFoodId(entry.foodId)).toBe(true)
    expect(entry.name).toBe('Latte')
    expect(entry.nutrients).toMatchObject({ calories: 180, protein: 8, saturatedFat: 3, carbs: 14, fat: 3 })
  })

  it('builds a combo and logs every saved portion', () => {
    const oats = food()
    const eggs = food({ id: 'eggs', name: 'Eggs', sourceKey: 'custom:eggs' })
    const entries: LogEntry[] = [
      {
        id: 'e1',
        date: '2026-12-11',
        meal: 'breakfast',
        foodId: 'oats',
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
      {
        id: 'e2',
        date: '2026-12-11',
        meal: 'breakfast',
        foodId: 'quick:nope',
        name: 'Quick add',
        brand: '',
        quantity: 1,
        unit: 'serving',
        servingLabel: 'serving',
        gramsPerServing: null,
        nutrients,
        createdAt: 2,
        updatedAt: 2,
      },
    ]
    const combo = comboFromEntries('Usual breakfast', entries, [oats, eggs], 'breakfast', 9)
    expect(combo?.items).toEqual([{ foodId: 'oats', name: 'Oats', quantity: 60, unit: 'g' }])
    const logged = comboEntries(combo!, [oats], { date: '2026-12-12', meal: 'breakfast' }, 11)
    expect(logged.entries).toHaveLength(1)
    expect(logged.entries[0]).toMatchObject({ date: '2026-12-12', quantity: 60, unit: 'g', foodId: 'oats' })
    expect(logged.entries[0]?.nutrients.protein).toBeCloseTo(12)
    const missing = comboEntries(combo!, [], { date: '2026-12-12', meal: 'breakfast' })
    expect(missing.missing).toEqual(['Oats'])
  })

  it('prefers the on-phone USDA key over a build-time key', () => {
    expect(usdaKey({ ...DEFAULT_SETTINGS, usdaApiKey: 'phone' }, 'build')).toBe('phone')
    expect(usdaKey(DEFAULT_SETTINGS, 'build')).toBe('build')
    expect(usdaKey(DEFAULT_SETTINGS, '  ')).toBe('DEMO_KEY')
  })
})

describe('history views', () => {
  const settings = DEFAULT_SETTINGS

  it('covers a 90 day window and averages carbs and fiber', () => {
    const dates = dateRange('2026-12-11', 90)
    expect(dates).toHaveLength(90)
    expect(dates[0]).toBe('2026-09-13')
    expect(dates.at(-1)).toBe('2026-12-11')
    const summary = summarizeWindow(
      ['2026-12-10', '2026-12-11'],
      [
        {
          id: 'e',
          date: '2026-12-11',
          meal: 'dinner',
          foodId: 'oats',
          name: 'Oats',
          brand: '',
          quantity: 1,
          unit: 'serving',
          servingLabel: 'serving',
          gramsPerServing: null,
          nutrients: { ...nutrients, carbs: 40, fiber: 12, protein: 30, calories: 400 },
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      settings,
    )
    expect(summary.carbsAvg).toBeCloseTo(20)
    expect(summary.fiberAvg).toBeCloseTo(6)
    expect(summary.carbsLoggedAvg).toBeCloseTo(40)
    expect(summary.points[1]?.fiber).toBe(12)
  })

  it('averages by week and counts a protein streak that ignores an unfinished today', () => {
    const points = [
      point('2026-12-08', 150, 10),
      point('2026-12-09', 160, 12),
      point('2026-12-10', 155, 15),
      point('2026-12-11', 40, 2),
    ]
    expect(goalStreak(points, settings, '2026-12-11')).toBe(3)
    expect(goalStreak(points.map((item) => (item.date === '2026-12-11' ? { ...item, protein: 150, saturatedFat: 10 } : item)), settings, '2026-12-11')).toBe(4)
    expect(goalStreak([point('2026-12-10', 150, settings.satFatLimit + 5), point('2026-12-11', 10, 1, { logged: false })], settings, '2026-12-11')).toBe(0)
    const weeks = weeklyAverages(points)
    expect(weeks).toHaveLength(1)
    expect(weeks[0]?.start).toBe('2026-12-07')
    expect(weeks[0]?.protein).toBeCloseTo((150 + 160 + 155 + 40) / 4)
    expect(weeks[0]?.carbs).toBe(180)
  })

  it('puts workouts and body weight on one timeline', () => {
    const rows = buildTimeline(
      ['2026-12-10', '2026-12-11'],
      [
        {
          date: '2026-12-11',
          activeKcal: 400,
          restingKcal: null,
          steps: 8000,
          weightKg: 80,
          workouts: [{ type: 'Run', minutes: 30, kcal: 280 }],
          updatedAt: 1,
        },
      ],
      [session('s1', '2026-12-10', [exercise('Barbell bench press', [set(135, 8)])])],
    )
    expect(rows.map((row) => row.date)).toEqual(['2026-12-11', '2026-12-10'])
    expect(rows[0]?.weightLb).toBeCloseTo(80 * 2.2046226218)
    expect(rows[0]?.labels).toEqual(['Run · 30 min'])
    expect(rows[1]?.labels[0]).toContain('Push')
    expect(rows[1]?.weightLb).toBeNull()
  })
})

describe('workout upgrades', () => {
  it('marks a heavier set or a better estimated max as a personal record', () => {
    const history = [
      session('a', '2026-12-01', [exercise('Barbell bench press', [set(135, 8)])]),
      session('b', '2026-12-08', [exercise('Barbell bench press', [set(145, 5)])]),
    ]
    expect(recordMarks(history, 'Barbell bench press', [set(155, 5)], 'today')).toEqual({ weight: true, e1rm: true })
    expect(recordMarks(history, 'Barbell bench press', [set(140, 3)], 'today').weight).toBe(false)
    expect(recordMarks(history, 'Barbell bench press', [set(100, 5)], 'a').weight).toBe(false)
  })

  it('suggests a deload when three sessions do not improve and can copy the last one', () => {
    const history = [
      session('a', '2026-12-01', [exercise('Squat', [set(200, 5)])]),
      session('b', '2026-12-04', [exercise('Squat', [set(200, 5)])]),
      session('c', '2026-12-08', [exercise('Squat', [set(200, 4)])]),
    ]
    const suggestion = deloadSuggestion(exerciseHistory(history, 'Squat'))
    expect(suggestion).toMatchObject({ fromLb: 200, sessions: 3 })
    expect(suggestion?.toLb).toBe(180)
    const improving = [
      session('a', '2026-12-01', [exercise('Squat', [set(185, 5)])]),
      session('b', '2026-12-04', [exercise('Squat', [set(190, 5)])]),
      session('c', '2026-12-08', [exercise('Squat', [set(200, 5)])]),
    ]
    expect(deloadSuggestion(exerciseHistory(improving, 'Squat'))).toBeNull()
    const source = latestCopyableSession(history, '2026-12-11')
    expect(source?.id).toBe('c')
    const copy = copySessionOntoDate(source!, '2026-12-11', 50)
    expect(copy.id).not.toBe('c')
    expect(copy.date).toBe('2026-12-11')
    expect(copy.exercises[0]?.sets[0]).toMatchObject({ weightLb: 200, reps: 4, done: false })
    expect(copy.exercises[0]?.id).not.toBe('Squat')
  })

  it('creates, edits, and deletes a custom template beside the built-in split', async () => {
    const names = () => getStrengthTemplates().then((templates) => templates.map((template) => template.name))
    expect(await names()).toEqual(['Push', 'Pull', 'Legs'])
    await putStrengthTemplate({ id: 'upper', name: 'Upper', sort: 3, exercises: [], updatedAt: 1 })
    await putStrengthTemplate({
      id: 'upper',
      name: 'Upper A',
      sort: 3,
      exercises: [{ id: 'row', name: 'Cable row', sets: 3, repMin: 8, repMax: 12, gear: 'machine' }],
      updatedAt: 2,
    })
    expect(await names()).toContain('Upper A')
    await deleteStrengthTemplate('upper')
    expect(await names()).toEqual(['Push', 'Pull', 'Legs'])
  })

  it('keeps rest time from the end timestamp when the clock jumps', () => {
    const started = beginRest(idleRestTimer(90), 1_000)
    expect(formatRest(syncRestTimer(started, 1_000 + 50_000).remainingMs)).toBe('0:40')
    expect(syncRestTimer(started, 1_000 + 120_000)).toMatchObject({ running: false, remainingMs: 0 })
    const longer = beginRest(idleRestTimer(180), 5_000)
    expect(syncRestTimer(longer, 5_000 + 50_000).remainingMs).toBe(130_000)
  })
})
