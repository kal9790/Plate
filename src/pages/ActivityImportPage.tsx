import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useStore } from '../context/store'
import { parseActivityPayload } from '../lib/activity'
import { putActivity } from '../lib/db'
import { dayPath } from '../lib/routes'

export function ActivityImportPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { refresh, showToast } = useStore()
  const [error, setError] = useState<string | null>(null)
  const payload = params.get('d')

  useEffect(() => {
    document.title = 'Activity · Plate'
  }, [])

  useEffect(() => {
    if (!payload) return
    let cancelled = false
    try {
      const activity = parseActivityPayload(payload)
      void putActivity(activity)
        .then(() => {
          if (cancelled) return
          refresh()
          showToast({ message: `Saved activity for ${activity.date}` })
          navigate(dayPath(activity.date), { replace: true })
        })
        .catch((reason: unknown) => {
          if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not save that activity.')
        })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not read that activity update.')
    }
    return () => {
      cancelled = true
    }
  }, [navigate, payload, refresh, showToast])

  return (
    <div className="px-4">
      <PageHeader title="Activity" backTo="/" backLabel="Today" />
      {payload ? (
        <p className="mt-4 text-sm">{error ?? 'Saving this update on this phone…'}</p>
      ) : (
        <p className="mt-4 text-sm text-muted">
          This page is for an activity link. Open Plate from the home screen and tap Paste activity so the numbers stay with the app you use.
        </p>
      )}
    </div>
  )
}
