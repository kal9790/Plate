import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import { parseBackup } from './backup'
import { sanitizeSettings } from './backup'
import { foodsWithRememberedPortions } from './foods'
import { DEFAULT_SETTINGS } from './settings'
import { builtinTemplates } from './strength'
import type {
  BackupFile,
  DayActivity,
  DayNote,
  Food,
  LiftSession,
  LiftTemplate,
  LogEntry,
  MealCombo,
  PlateMeta,
  SafetySnapshot,
  Settings,
} from './types'

interface PlateSchema extends DBSchema {
  foods: {
    key: string
    value: Food
    indexes: { 'by-barcode': string; 'by-source': string }
  }
  entries: {
    key: string
    value: LogEntry
    indexes: { 'by-date': string }
  }
  settings: {
    key: string
    value: Settings
  }
  days: {
    key: string
    value: DayNote
  }
  activity: {
    key: string
    value: DayActivity
  }
  strengthTemplates: {
    key: string
    value: LiftTemplate
  }
  strengthSessions: {
    key: string
    value: LiftSession
    indexes: { 'by-date': string }
  }
  combos: {
    key: string
    value: MealCombo
  }
  meta: {
    key: string
    value: PlateMeta
  }
  snapshots: {
    key: string
    value: SafetySnapshot
  }
}

const DB_NAME = 'plate'
const DB_VERSION = 4
const SNAPSHOT_ID = 'pre-import' as const

let dbPromise: Promise<IDBPDatabase<PlateSchema>> | null = null

export function resetDbConnection(): void {
  dbPromise = null
}

export async function closeDb(): Promise<void> {
  if (!dbPromise) return
  const db = await dbPromise
  db.close()
  resetDbConnection()
}

function database(): Promise<IDBPDatabase<PlateSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<PlateSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('foods')) {
          const foods = db.createObjectStore('foods', { keyPath: 'id' })
          foods.createIndex('by-barcode', 'barcode')
          foods.createIndex('by-source', 'sourceKey')
        }
        if (!db.objectStoreNames.contains('entries')) {
          const entries = db.createObjectStore('entries', { keyPath: 'id' })
          entries.createIndex('by-date', 'date')
        }
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('days')) db.createObjectStore('days', { keyPath: 'date' })
        if (!db.objectStoreNames.contains('activity')) db.createObjectStore('activity', { keyPath: 'date' })
        if (!db.objectStoreNames.contains('strengthTemplates')) {
          const templates = db.createObjectStore('strengthTemplates', { keyPath: 'id' })
          for (const template of builtinTemplates()) templates.put(template)
        }
        if (!db.objectStoreNames.contains('strengthSessions')) {
          const sessions = db.createObjectStore('strengthSessions', { keyPath: 'id' })
          sessions.createIndex('by-date', 'date')
        }
        if (!db.objectStoreNames.contains('combos')) db.createObjectStore('combos', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' })
      },
    }).catch((error: unknown) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

export async function getAllFoods(): Promise<Food[]> {
  return (await database()).getAll('foods')
}

export async function getFood(id: string): Promise<Food | undefined> {
  return (await database()).get('foods', id)
}

export async function putFood(food: Food): Promise<void> {
  await (await database()).put('foods', food)
}

export async function deleteFood(id: string): Promise<void> {
  await (await database()).delete('foods', id)
}

export async function getEntry(id: string): Promise<LogEntry | undefined> {
  return (await database()).get('entries', id)
}

export async function getEntriesByDate(date: string): Promise<LogEntry[]> {
  const entries = await (await database()).getAllFromIndex('entries', 'by-date', date)
  return entries.sort((a, b) => a.createdAt - b.createdAt)
}

export async function getEntriesBetween(start: string, end: string): Promise<LogEntry[]> {
  const range = IDBKeyRange.bound(start, end)
  return (await database()).getAllFromIndex('entries', 'by-date', range)
}

export async function putEntry(entry: LogEntry): Promise<void> {
  await (await database()).put('entries', entry)
}

export async function putEntries(entries: LogEntry[]): Promise<void> {
  const db = await database()
  const tx = db.transaction('entries', 'readwrite')
  await Promise.all(entries.map((entry) => tx.store.put(entry)))
  await tx.done
}

export async function deleteEntry(id: string): Promise<void> {
  await (await database()).delete('entries', id)
}

export async function deleteEntries(ids: string[]): Promise<void> {
  const db = await database()
  const tx = db.transaction('entries', 'readwrite')
  await Promise.all(ids.map((id) => tx.store.delete(id)))
  await tx.done
}

export async function getSettings(): Promise<Settings> {
  const stored = await (await database()).get('settings', 'app')
  return sanitizeSettings(stored ?? DEFAULT_SETTINGS)
}

export async function putSettings(settings: Settings): Promise<void> {
  await (await database()).put('settings', { ...settings, id: 'app', updatedAt: Date.now() })
}

export async function getDay(date: string): Promise<DayNote | undefined> {
  return (await database()).get('days', date)
}

export async function putDay(day: DayNote): Promise<void> {
  await (await database()).put('days', day)
}

export async function getActivity(date: string): Promise<DayActivity | undefined> {
  return (await database()).get('activity', date)
}

export async function getActivitiesBetween(start: string, end: string): Promise<DayActivity[]> {
  const range = IDBKeyRange.bound(start, end)
  return (await database()).getAll('activity', range)
}

export async function putActivity(activity: DayActivity): Promise<void> {
  await (await database()).put('activity', activity)
}

export async function getStrengthTemplates(): Promise<LiftTemplate[]> {
  const templates = await (await database()).getAll('strengthTemplates')
  return templates.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
}

export async function putStrengthTemplate(template: LiftTemplate): Promise<void> {
  await (await database()).put('strengthTemplates', template)
}

export async function deleteStrengthTemplate(id: string): Promise<void> {
  await (await database()).delete('strengthTemplates', id)
}

export async function getStrengthSessions(): Promise<LiftSession[]> {
  return (await database()).getAll('strengthSessions')
}

export async function getStrengthSessionsByDate(date: string): Promise<LiftSession[]> {
  const sessions = await (await database()).getAllFromIndex('strengthSessions', 'by-date', date)
  return sessions.sort((a, b) => a.createdAt - b.createdAt)
}

export async function getStrengthSessionsBetween(start: string, end: string): Promise<LiftSession[]> {
  const range = IDBKeyRange.bound(start, end)
  return (await database()).getAllFromIndex('strengthSessions', 'by-date', range)
}

export async function putStrengthSession(session: LiftSession): Promise<void> {
  await (await database()).put('strengthSessions', session)
}

export async function deleteStrengthSession(id: string): Promise<void> {
  await (await database()).delete('strengthSessions', id)
}

export async function getMealCombos(): Promise<MealCombo[]> {
  const combos = await (await database()).getAll('combos')
  return combos.sort((a, b) => a.name.localeCompare(b.name))
}

export async function putMealCombo(combo: MealCombo): Promise<void> {
  await (await database()).put('combos', combo)
}

export async function deleteMealCombo(id: string): Promise<void> {
  await (await database()).delete('combos', id)
}

export async function getBackupMeta(): Promise<PlateMeta> {
  const stored = await (await database()).get('meta', 'app')
  if (!stored || typeof stored.lastBackupAt !== 'number') return { id: 'app', lastBackupAt: null }
  return { id: 'app', lastBackupAt: stored.lastBackupAt }
}

export async function recordBackupTime(at = Date.now()): Promise<number> {
  await (await database()).put('meta', { id: 'app', lastBackupAt: at })
  return at
}

export async function getSafetySnapshot(): Promise<SafetySnapshot | undefined> {
  return (await database()).get('snapshots', SNAPSHOT_ID)
}

export async function putSafetySnapshot(snapshot: SafetySnapshot): Promise<void> {
  await (await database()).put('snapshots', snapshot)
}

export async function rememberPortions(entries: LogEntry[], now = Date.now()): Promise<void> {
  const foods = await getAllFoods()
  const updated = foodsWithRememberedPortions(foods, entries, now)
  const previous = new Map(foods.map((food) => [food.id, food]))
  const changed = updated.filter((food) => previous.get(food.id)?.lastUsedAt !== food.lastUsedAt)
  if (changed.length === 0) return
  const db = await database()
  const tx = db.transaction('foods', 'readwrite')
  await Promise.all(changed.map((food) => tx.store.put(food)))
  await tx.done
}

export async function exportData(): Promise<BackupFile> {
  const db = await database()
  const [foods, entries, settings, days, activity, strengthTemplates, strengthSessions, mealCombos] = await Promise.all([
    db.getAll('foods'),
    db.getAll('entries'),
    db.get('settings', 'app'),
    db.getAll('days'),
    db.getAll('activity'),
    db.getAll('strengthTemplates'),
    db.getAll('strengthSessions'),
    db.getAll('combos'),
  ])
  return {
    app: 'plate',
    version: 3,
    exportedAt: new Date().toISOString(),
    foods,
    entries,
    settings: sanitizeSettings(settings ?? DEFAULT_SETTINGS),
    days,
    activity,
    strengthTemplates,
    strengthSessions,
    mealCombos,
  }
}

async function writeImportedBackup(backup: BackupFile): Promise<void> {
  const db = await database()
  const replaceCombos = backup.mealCombos != null
  const tx = db.transaction(
    ['foods', 'entries', 'settings', 'days', 'activity', 'strengthTemplates', 'strengthSessions', 'combos'],
    'readwrite',
  )
  const clears = [
    tx.objectStore('foods').clear(),
    tx.objectStore('entries').clear(),
    tx.objectStore('settings').clear(),
    tx.objectStore('days').clear(),
    tx.objectStore('activity').clear(),
    tx.objectStore('strengthTemplates').clear(),
    tx.objectStore('strengthSessions').clear(),
  ]
  if (replaceCombos) clears.push(tx.objectStore('combos').clear())
  await Promise.all(clears)
  const writes = [
    ...backup.foods.map((food) => tx.objectStore('foods').put(food)),
    ...backup.entries.map((entry) => tx.objectStore('entries').put(entry)),
    tx.objectStore('settings').put(backup.settings),
    ...backup.days.map((day) => tx.objectStore('days').put(day)),
    ...(backup.activity ?? []).map((item) => tx.objectStore('activity').put(item)),
    ...(backup.version === 1 && (backup.strengthTemplates ?? []).length === 0
      ? builtinTemplates()
      : (backup.strengthTemplates ?? [])
    ).map((item) => tx.objectStore('strengthTemplates').put(item)),
    ...(backup.strengthSessions ?? []).map((item) => tx.objectStore('strengthSessions').put(item)),
    ...(replaceCombos ? (backup.mealCombos ?? []).map((combo) => tx.objectStore('combos').put(combo)) : []),
  ]
  await Promise.all(writes)
  await tx.done
}

export async function importData(backup: BackupFile): Promise<void> {
  const current = await exportData()
  await putSafetySnapshot({ id: SNAPSHOT_ID, savedAt: Date.now(), backup: current })
  await writeImportedBackup(backup)
}

export async function restoreSafetySnapshot(): Promise<SafetySnapshot | null> {
  const snapshot = await getSafetySnapshot()
  if (!snapshot) return null
  await writeImportedBackup(snapshot.backup)
  return snapshot
}

export async function importBackupText(raw: string): Promise<BackupFile> {
  const backup = parseBackup(raw)
  await importData(backup)
  return backup
}

export async function clearAll(): Promise<void> {
  const db = await database()
  const tx = db.transaction(
    ['foods', 'entries', 'settings', 'days', 'activity', 'strengthTemplates', 'strengthSessions', 'combos', 'snapshots'],
    'readwrite',
  )
  await Promise.all([
    tx.objectStore('foods').clear(),
    tx.objectStore('entries').clear(),
    tx.objectStore('settings').clear(),
    tx.objectStore('days').clear(),
    tx.objectStore('activity').clear(),
    tx.objectStore('strengthTemplates').clear(),
    tx.objectStore('strengthSessions').clear(),
    tx.objectStore('combos').clear(),
    tx.objectStore('snapshots').clear(),
  ])
  for (const template of builtinTemplates()) tx.objectStore('strengthTemplates').put(template)
  await tx.done
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist()
  } catch {
    // iOS may ignore the request. Export remains the real backup.
  }
}
