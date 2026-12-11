import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../context/store'
import { advanceFollowingRoute, nextActiveDate, routeFollowsToday } from '../lib/dayRollover'

/** Advances a suspended home-screen session onto the new calendar day without moving a past date the user opened on purpose. */
export function DayRollover({ today }: { today: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { activeDate, setActiveDate } = useStore()
  const previous = useRef(today)

  useEffect(() => {
    const from = previous.current
    if (from === today) return
    const nextDate = nextActiveDate(activeDate, from, today)
    if (nextDate !== activeDate) setActiveDate(nextDate)
    if (routeFollowsToday(location.pathname, from)) {
      const nextPath = advanceFollowingRoute(location.pathname, from, today)
      if (nextPath) navigate(`${nextPath}${location.search}`, { replace: true })
    }
    previous.current = today
  }, [today, location, navigate, setActiveDate, activeDate])

  return null
}
