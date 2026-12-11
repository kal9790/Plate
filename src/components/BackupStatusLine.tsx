import { backupNudgeVisible, backupStatusText } from '../lib/backupStatus'

export function BackupStatusLine({ lastBackupAt, onSave }: { lastBackupAt: number | null; onSave: () => void }) {
  const nudge = backupNudgeVisible(lastBackupAt)
  return (
    <p className="mt-2 text-center text-xs text-muted">
      {backupStatusText(lastBackupAt)}
      {nudge ? (
        <>
          {' · '}
          <button type="button" onClick={onSave} className="font-semibold text-protein">
            Save to Files
          </button>
        </>
      ) : null}
    </p>
  )
}
