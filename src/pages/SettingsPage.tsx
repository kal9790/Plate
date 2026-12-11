import { useEffect, useState, type ReactNode } from 'react'
import { ConfirmDialog } from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { Switch } from '../components/ui/switch'
import { useStore } from '../context/store'
import { parseActivityPayload } from '../lib/activity'
import { readBuildInfo } from '../lib/buildInfo'
import { checkForAppUpdate } from '../lib/pwaUpdate'
import { parseBackup, serializeBackup } from '../lib/backup'
import { exportData, putActivity } from '../lib/db'
import { todayISO } from '../lib/dates'
import { backupFilename, deliverBackupFile, downloadBlob } from '../lib/shareBackup'
import type { Settings } from '../lib/types'

export function SettingsPage() {
  const { settings, saveSettings, replaceAll, wipe, showToast, refresh, markBackedUp, safetySnapshotAt, restoreSafetyCopy, lastBackupAt } = useStore()
  const [draft, setDraft] = useState(settings)
  const [error, setError] = useState<string | null>(null)
  const [pendingImport, setPendingImport] = useState<string | null>(null)
  const [importPreview, setImportPreview] = useState<string | null>(null)
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [exportText, setExportText] = useState<string | null>(null)
  const [installed, setInstalled] = useState(false)
  const build = readBuildInfo()

  useEffect(() => {
    document.title = 'Settings · Plate'
    const media = window.matchMedia('(display-mode: standalone)')
    const ios = 'standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    setInstalled(media.matches || ios)
  }, [])

  useEffect(() => {
    setDraft(settings)
  }, [settings])

  function setNumber(key: keyof Settings, raw: string, required: boolean) {
    if (raw.trim() === '') {
      setDraft((current) => ({ ...current, [key]: required ? current[key] : null }))
      return
    }
    const value = Number(raw)
    if (!Number.isFinite(value)) return
    setDraft((current) => ({ ...current, [key]: value }))
  }

  async function pasteHealth() {
    try {
      const text = await navigator.clipboard.readText()
      const activity = parseActivityPayload(text)
      await putActivity(activity)
      refresh()
      showToast({ message: `Saved activity for ${activity.date}` })
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : 'Could not read the clipboard.' })
    }
  }

  async function importHealthFile(file: File | undefined) {
    if (!file) return
    try {
      const activity = parseActivityPayload(await file.text())
      await putActivity(activity)
      refresh()
      showToast({ message: `Saved activity for ${activity.date}` })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not read that activity file.')
    }
  }

  async function save() {
    if (draft.proteinMin <= 0 || draft.proteinMax <= 0) {
      setError('Protein targets need to be greater than zero.')
      return
    }
    if (draft.proteinMin > draft.proteinMax) {
      setError('The protein minimum should be at or below the top of the range.')
      return
    }
    if (draft.satFatLimit <= 0) {
      setError('The saturated fat limit needs to be greater than zero.')
      return
    }
    if (draft.satFatAimMin > draft.satFatLimit) {
      setError('The saturated fat aim should be at or below the limit.')
      return
    }
    if (draft.lowSugarWeekdays && (draft.weekdaySugarLimit == null || draft.weekdaySugarLimit < 0)) {
      setError('Set a weekday sugar limit, or turn that option off.')
      return
    }
    setError(null)
    await saveSettings({ ...draft, usdaApiKey: draft.usdaApiKey.trim() })
    showToast({ message: 'Settings saved' })
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    if (file.size > 20_000_000) {
      setError('That backup is too large.')
      return
    }
    const text = await file.text()
    try {
      const backup = parseBackup(text)
      setPendingImport(text)
      const workouts = backup.strengthSessions?.length ?? 0
      setImportPreview(
        `${backup.foods.length} foods, ${backup.entries.length} log entries, and ${workouts} workout${workouts === 1 ? '' : 's'}. This replaces everything on this phone. Plate keeps a safety copy of what is here now, so you can restore it in one tap.`,
      )
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not read that backup.')
    }
  }

  async function confirmImport() {
    if (!pendingImport) return
    const backup = parseBackup(pendingImport)
    await replaceAll(backup)
    setPendingImport(null)
    setImportPreview(null)
    showToast({ message: 'Backup imported' })
  }

  async function shareBackup() {
    const backup = await exportData()
    const result = await deliverBackupFile(serializeBackup(backup), backupFilename(todayISO()), navigator)
    if (result === 'cancelled') return
    await markBackedUp()
    showToast({ message: result === 'shared' ? 'Backup ready to save' : 'Backup downloaded' })
  }

  async function download() {
    const backup = await exportData()
    const json = serializeBackup(backup)
    downloadBlob(new Blob([json], { type: 'application/json' }), backupFilename(todayISO()))
    await markBackedUp()
  }

  async function copyJson() {
    const backup = await exportData()
    const json = serializeBackup(backup)
    try {
      await navigator.clipboard.writeText(json)
      await markBackedUp()
      showToast({ message: 'Backup copied' })
    } catch {
      await markBackedUp()
      setExportText(json)
    }
  }

  async function restoreSnapshot() {
    try {
      await restoreSafetyCopy()
      showToast({ message: 'Restored the copy from before the last import' })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not restore that copy.')
    }
  }

  return (
    <div className="px-4 pb-8">
      <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">Plate</p>
      <h1 className="font-display text-4xl leading-none tracking-tight">Settings</h1>
      <p className="mt-2 text-sm text-muted">Targets live on this phone. Leave a box blank when you do not want one.</p>

      <Section title="Protein">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Minimum g" value={draft.proteinMin} onChange={(value) => setNumber('proteinMin', value, true)} />
          <NumberField label="Top of range g" value={draft.proteinMax} onChange={(value) => setNumber('proteinMax', value, true)} />
        </div>
        <p className="text-xs text-muted">Today shows how many grams are left to reach the minimum.</p>
      </Section>

      <Section title="Saturated fat">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Aim from g" value={draft.satFatAimMin} onChange={(value) => setNumber('satFatAimMin', value, true)} />
          <NumberField label="Limit g" value={draft.satFatLimit} onChange={(value) => setNumber('satFatLimit', value, true)} />
        </div>
        <p className="text-xs text-muted">Today shows room left under the limit and flags a day that goes over.</p>
      </Section>

      <Section title="Other targets">
        <NumberField label="Calories" value={draft.calorieTarget} onChange={(value) => setNumber('calorieTarget', value, false)} placeholder="Blank" />
        <NumberField label="Carbs g" value={draft.carbTarget} onChange={(value) => setNumber('carbTarget', value, false)} placeholder="Blank" />
        <NumberField label="Fat g" value={draft.fatTarget} onChange={(value) => setNumber('fatTarget', value, false)} placeholder="Blank" />
        <NumberField label="Fiber g" value={draft.fiberTarget} onChange={(value) => setNumber('fiberTarget', value, false)} placeholder="Blank, a floor" />
        <NumberField label="Sugar limit g" value={draft.sugarLimit} onChange={(value) => setNumber('sugarLimit', value, false)} placeholder="Blank" />
        <NumberField label="Sodium limit mg" value={draft.sodiumLimit} onChange={(value) => setNumber('sodiumLimit', value, false)} placeholder="Blank" />
      </Section>

      <Section title="Low-sugar weekdays">
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span className="text-sm font-medium">Use a stricter sugar limit Monday to Friday</span>
          <Switch checked={draft.lowSugarWeekdays} onCheckedChange={(checked) => setDraft((current) => ({ ...current, lowSugarWeekdays: checked }))} />
        </label>
        {draft.lowSugarWeekdays ? (
          <NumberField label="Weekday sugar limit g" value={draft.weekdaySugarLimit} onChange={(value) => setNumber('weekdaySugarLimit', value, false)} />
        ) : null}
        <p className="text-xs text-muted">The limit uses added sugar when a food has it, and total sugar otherwise.</p>
      </Section>

      <Section title="USDA key">
        <Label htmlFor="usda-key">FoodData Central API key</Label>
        <Input
          id="usda-key"
          className="mt-1"
          value={draft.usdaApiKey}
          onChange={(event) => setDraft((current) => ({ ...current, usdaApiKey: event.target.value }))}
          placeholder="Blank uses a build-time key, then DEMO_KEY"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <p className="text-xs text-muted">
          The shared demo key is heavily rate-limited. A free personal key from fdc.nal.usda.gov is more reliable and stays on this phone. A build can also set VITE_USDA_API_KEY; the key in this box wins, and neither is committed to the repo. It is included in backups.
        </p>
      </Section>

      <Section title="Apple Health">
        <label className="flex min-h-12 items-center justify-between gap-3">
          <span className="text-sm font-medium">Add calories burned to the calorie target</span>
          <Switch
            checked={draft.addActiveCalories}
            onCheckedChange={(checked) => setDraft((current) => ({ ...current, addActiveCalories: checked }))}
          />
        </label>
        <p className="text-xs text-muted">
          Off by default. When on, an imported active-calorie total is added to that day's calorie target. Eaten and burned still show either way.
        </p>
        <Button variant="secondary" className="w-full" onClick={() => void pasteHealth()}>
          Paste activity
        </Button>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Import an activity file</span>
          <input
            type="file"
            accept="text/plain,application/json,.txt,.json"
            className="block w-full text-sm"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void importHealthFile(file)
            }}
          />
        </label>
        <p className="text-xs text-muted">
          Paste or import from inside this home-screen app. A link opened by Shortcuts goes to Safari, which keeps a separate copy of Plate's data.
        </p>
      </Section>

      {error ? <p className="mt-4 text-sm text-over" role="alert">{error}</p> : null}
      <Button className="mt-5 w-full" size="lg" onClick={() => void save()}>
        Save settings
      </Button>

      <Section title="Backup">
        <p className="text-sm text-muted">
          {lastBackupAt == null ? 'Never backed up.' : 'Export JSON before you switch phones.'} iOS can clear website data that has not been opened in a while.
        </p>
        <Button className="w-full" onClick={() => void shareBackup()}>
          Save to Files / iCloud
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => void download()}>
          Download backup
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => void copyJson()}>
          Copy backup JSON
        </Button>
        <label className="block">
          <span className="sr-only">Import backup</span>
          <input
            type="file"
            accept="application/json,.json"
            className="block w-full text-sm"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void onFile(file)
            }}
          />
        </label>
        {safetySnapshotAt != null ? (
          <Button variant="secondary" className="w-full" onClick={() => void restoreSnapshot()}>
            Restore pre-import copy
          </Button>
        ) : null}
        {safetySnapshotAt != null ? (
          <p className="text-xs text-muted">Saved on this phone {new Date(safetySnapshotAt).toLocaleString()} before the last import replaced your data.</p>
        ) : null}
      </Section>

      <Section title="Home screen">
        {installed ? (
          <p className="text-sm">Plate is open from your home screen.</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Open this site in Safari.</li>
            <li>Tap the Share button.</li>
            <li>Tap Add to Home Screen, then Add.</li>
            <li>Open Plate from the icon. Logging works offline.</li>
          </ol>
        )}
      </Section>

      <Section title="This copy">
        <p className="text-sm font-medium">Build {build.commit}</p>
        <p className="text-xs text-muted">{build.stamp}</p>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() => {
            void checkForAppUpdate().then((result) => {
              if (result === 'updated') showToast({ message: 'Update found. Reloading if it is ready.' })
              else if (result === 'unavailable') showToast({ message: 'Updates run in the installed app.' })
              else showToast({ message: 'This is the latest version.' })
            })
          }}
        >
          Check for updates
        </Button>
      </Section>

      <Section title="This phone">
        <p className="text-sm text-muted">Plate does not have an account. Food search is the only time it uses the network.</p>
        <Button variant="danger" onClick={() => setConfirmWipe(true)}>
          Delete all data
        </Button>
      </Section>

      <ConfirmDialog
        open={pendingImport != null}
        title="Replace data on this phone?"
        body={importPreview ?? ''}
        confirmLabel="Import"
        tone="danger"
        onClose={() => {
          setPendingImport(null)
          setImportPreview(null)
        }}
        onConfirm={() => void confirmImport()}
      />
      <ConfirmDialog
        open={confirmWipe}
        title="Delete everything?"
        body="Foods, log entries, combos, workouts, activity, and targets on this phone will be removed. The pre-import safety copy goes with them."
        confirmLabel="Delete"
        tone="danger"
        onClose={() => setConfirmWipe(false)}
        onConfirm={() => {
          setConfirmWipe(false)
          void wipe().then(() => showToast({ message: 'All data deleted' }))
        }}
      />
      {exportText ? (
        <div className="mt-4">
          <Label htmlFor="export-json">Backup JSON</Label>
          <textarea
            id="export-json"
            readOnly
            value={exportText}
            className="mt-1 h-40 w-full rounded-2xl border border-line bg-elev p-3 text-xs"
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
      ) : null}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 grid gap-3 border-t border-line pt-4">
      <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">{title}</h2>
      {children}
    </section>
  )
}

function NumberField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: number | null
  onChange: (value: string) => void
  placeholder?: string
}) {
  const [text, setText] = useState(value == null ? '' : String(value))
  return (
    <label className="block">
      <Label>{label}</Label>
      <Input
        className="mt-1"
        inputMode="decimal"
        value={text}
        placeholder={placeholder}
        onChange={(event) => {
          setText(event.target.value)
          onChange(event.target.value)
        }}
        onBlur={() => {
          if (text.trim() === '') return
          if (!Number.isFinite(Number(text))) setText(value == null ? '' : String(value))
        }}
      />
    </label>
  )
}
