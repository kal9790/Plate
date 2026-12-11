import { parseISODate, todayISO } from './dates'

export const BACKUP_NUDGE_DAYS = 7

export function calendarDaysSince(then: number, now = Date.now()): number {
  const start = parseISODate(todayISO(new Date(then))).getTime()
  const end = parseISODate(todayISO(new Date(now))).getTime()
  return Math.round((end - start) / 86_400_000)
}

export function backupStatusText(lastBackupAt: number | null, now = Date.now()): string {
  if (lastBackupAt == null) return 'Never backed up'
  const days = calendarDaysSince(lastBackupAt, now)
  if (days <= 0) return 'Last backed up today'
  if (days === 1) return 'Last backed up 1 day ago'
  return `Last backed up ${days} days ago`
}

export function backupNudgeVisible(lastBackupAt: number | null, now = Date.now(), threshold = BACKUP_NUDGE_DAYS): boolean {
  if (lastBackupAt == null) return true
  return calendarDaysSince(lastBackupAt, now) >= threshold
}
