export function shortCommit(commit: string | undefined): string {
  const trimmed = (commit ?? '').trim()
  if (!trimmed || trimmed === 'dev') return 'dev'
  return trimmed.slice(0, 7)
}

export function formatBuildStamp(iso: string | undefined): string {
  if (!iso) return 'Not a production build'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
  return `${formatted} ET`
}

export function readBuildInfo(): { commit: string; builtAt: string; stamp: string } {
  const commit = shortCommit(import.meta.env.VITE_PLATE_COMMIT)
  const builtAt = import.meta.env.VITE_PLATE_BUILD_TIME ?? ''
  return { commit, builtAt, stamp: formatBuildStamp(builtAt) }
}
