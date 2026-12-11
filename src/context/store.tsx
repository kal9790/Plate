import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { buildEntry, touchFood } from '../lib/foods'
import {
  clearAll,
  deleteEntry,
  deleteFood,
  exportData,
  getAllFoods,
  getBackupMeta,
  getSafetySnapshot,
  getSettings,
  importData,
  putEntry,
  putFood,
  putSettings,
  recordBackupTime,
  requestPersistentStorage,
  restoreSafetySnapshot,
} from '../lib/db'
import { todayISO } from '../lib/dates'
import type { BackupFile, Food, LogEntry, LogUnit, Meal, Settings } from '../lib/types'

type Toast = {
  message: string
  undo?: () => void
}

type LogInput = {
  date: string
  meal: Meal
  quantity: number
  unit: LogUnit
}

type StoreValue = {
  ready: boolean
  error: string | null
  foods: Food[]
  settings: Settings
  revision: number
  activeDate: string
  setActiveDate: (date: string) => void
  offline: boolean
  toast: Toast | null
  showToast: (toast: Toast) => void
  dismissToast: () => void
  saveSettings: (settings: Settings) => Promise<void>
  persistFood: (food: Food) => Promise<void>
  removeFood: (id: string) => Promise<void>
  logFood: (food: Food, input: LogInput) => Promise<{ entry: LogEntry; previous: Food }>
  removeEntry: (id: string) => Promise<void>
  restoreFood: (food: Food) => Promise<void>
  replaceAll: (backup: BackupFile) => Promise<void>
  wipe: () => Promise<void>
  downloadBackup: () => Promise<BackupFile>
  refresh: () => void
  lastBackupAt: number | null
  safetySnapshotAt: number | null
  stagedFood: Food | null
  stageFood: (food: Food) => void
  markBackedUp: () => Promise<void>
  restoreSafetyCopy: () => Promise<void>
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [foods, setFoods] = useState<Food[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [revision, setRevision] = useState(0)
  const [activeDate, setActiveDate] = useState(() => todayISO())
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false)
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null)
  const [safetySnapshotAt, setSafetySnapshotAt] = useState<number | null>(null)
  const [stagedFood, setStagedFood] = useState<Food | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimer = useRef<number | null>(null)

  const reload = useCallback(async () => {
    const [nextFoods, nextSettings, meta, snapshot] = await Promise.all([
      getAllFoods(),
      getSettings(),
      getBackupMeta(),
      getSafetySnapshot(),
    ])
    setFoods(nextFoods)
    setSettings(nextSettings)
    setLastBackupAt(meta.lastBackupAt)
    setSafetySnapshotAt(snapshot?.savedAt ?? null)
  }, [])

  useEffect(() => {
    let cancelled = false
    reload()
      .then(async () => {
        await requestPersistentStorage()
        if (!cancelled) setReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setError('Plate could not open on-device storage. If this is a private tab, open it in normal Safari.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [reload])

  useEffect(() => {
    const goOnline = () => setOffline(false)
    const goOffline = () => setOffline(true)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  const dismissToast = useCallback(() => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    setToast(null)
  }, [])

  const showToast = useCallback((next: Toast) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    setToast(next)
    const visibleFor = next.message.includes('Pasted:') ? 20000 : 6000
    toastTimer.current = window.setTimeout(() => setToast(null), visibleFor)
  }, [])

  const bump = useCallback(() => setRevision((value) => value + 1), [])

  const saveSettings = useCallback(
    async (next: Settings) => {
      await putSettings(next)
      setSettings(await getSettings())
    },
    [],
  )

  const persistFood = useCallback(
    async (food: Food) => {
      await putFood(food)
      await reload()
    },
    [reload],
  )

  const removeFood = useCallback(
    async (id: string) => {
      await deleteFood(id)
      await reload()
    },
    [reload],
  )

  const logFood = useCallback(
    async (food: Food, input: LogInput) => {
      const entry = buildEntry(food, input)
      if (!entry) throw new Error('Add nutrition or a serving size before logging this food.')
      const previous = food
      const updated = touchFood(food, input.quantity, input.unit)
      await putEntry(entry)
      await putFood(updated)
      await reload()
      bump()
      return { entry, previous }
    },
    [bump, reload],
  )

  const removeEntry = useCallback(
    async (id: string) => {
      await deleteEntry(id)
      bump()
    },
    [bump],
  )

  const restoreFood = useCallback(
    async (food: Food) => {
      await putFood(food)
      await reload()
      bump()
    },
    [bump, reload],
  )

  const replaceAll = useCallback(
    async (backup: BackupFile) => {
      await importData(backup)
      await reload()
      bump()
    },
    [bump, reload],
  )

  const wipe = useCallback(async () => {
    await clearAll()
    await reload()
    bump()
  }, [bump, reload])

  const downloadBackup = useCallback(async () => exportData(), [])

  const stageFood = useCallback((food: Food) => {
    setStagedFood(food)
  }, [])

  const markBackedUp = useCallback(async () => {
    const at = await recordBackupTime()
    setLastBackupAt(at)
  }, [])

  const restoreSafetyCopy = useCallback(async () => {
    const snapshot = await restoreSafetySnapshot()
    if (!snapshot) throw new Error('There is no safety copy to restore.')
    await reload()
    bump()
  }, [bump, reload])

  const value = useMemo<StoreValue | null>(() => {
    if (!settings) return null
    return {
      ready,
      error,
      foods,
      settings,
      revision,
      activeDate,
      setActiveDate,
      offline,
      toast,
      showToast,
      dismissToast,
      saveSettings,
      persistFood,
      removeFood,
      logFood,
      removeEntry,
      restoreFood,
      replaceAll,
      wipe,
      downloadBackup,
      refresh: bump,
      lastBackupAt,
      safetySnapshotAt,
      stagedFood,
      stageFood,
      markBackedUp,
      restoreSafetyCopy,
    }
  }, [
    ready,
    error,
    foods,
    settings,
    revision,
    activeDate,
    offline,
    toast,
    showToast,
    dismissToast,
    saveSettings,
    persistFood,
    removeFood,
    logFood,
    removeEntry,
    restoreFood,
    replaceAll,
    wipe,
    downloadBackup,
    bump,
    lastBackupAt,
    safetySnapshotAt,
    stagedFood,
    stageFood,
    markBackedUp,
    restoreSafetyCopy,
  ])

  if (error) {
    return (
      <div className="mx-auto min-h-dvh max-w-[480px] px-6 pt-safe">
        <h1 className="mt-16 font-display text-4xl">Storage is blocked</h1>
        <p className="mt-3 text-muted">{error}</p>
      </div>
    )
  }

  if (!value) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="font-display text-4xl tracking-tight">Plate</p>
      </div>
    )
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext)
  if (!value) throw new Error('Plate store is not ready.')
  return value
}
