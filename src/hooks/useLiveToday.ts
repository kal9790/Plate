import { useEffect, useState } from 'react'
import { todayISO } from '../lib/dates'
import { msUntilNextLocalMidnight } from '../lib/dayRollover'

/** Re-renders when the local calendar day changes, including after iOS resumes a suspended page. */
export function useLiveToday(): string {
  const [today, setToday] = useState(() => todayISO())
  useEffect(() => {
    const sync = () => {
      const next = todayISO()
      setToday((current) => (current === next ? current : next))
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', sync)
    window.addEventListener('pageshow', sync)
    const timer = window.setTimeout(sync, msUntilNextLocalMidnight())
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', sync)
      window.removeEventListener('pageshow', sync)
      window.clearTimeout(timer)
    }
  }, [today])
  return today
}
