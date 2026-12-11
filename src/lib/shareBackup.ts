import { isAbortError } from './abort'

export type ShareTarget = {
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
}

export function backupFilename(isoDate: string): string {
  return `plate-backup-${isoDate}.json`
}

export function backupFile(json: string, filename: string): File {
  return new File([json], filename, { type: 'application/json' })
}

export function canShareBackupFile(file: File, nav: ShareTarget): boolean {
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false
  try {
    return nav.canShare({ files: [file] })
  } catch {
    return false
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** Share sheet (Save to Files / iCloud on iPhone) when the browser allows a file, otherwise a download. */
export async function deliverBackupFile(
  json: string,
  filename: string,
  nav: ShareTarget,
  download: (file: File) => void = (file) => downloadBlob(file, file.name),
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = backupFile(json, filename)
  if (!canShareBackupFile(file, nav) || !nav.share) {
    download(file)
    return 'downloaded'
  }
  try {
    await nav.share({ files: [file], title: 'Plate backup' })
    return 'shared'
  } catch (error) {
    if (isAbortError(error)) return 'cancelled'
    download(file)
    return 'downloaded'
  }
}
