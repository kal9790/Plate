import { isISODate } from './dates'

const DATED_ROUTES = [
  /^\/day\/(\d{4}-\d{2}-\d{2})$/,
  /^\/breakdown\/(\d{4}-\d{2}-\d{2})\/[^/]+$/,
  /^\/add\/(\d{4}-\d{2}-\d{2})\/[^/]+$/,
  /^\/scan\/(\d{4}-\d{2}-\d{2})\/[^/]+$/,
  /^\/copy\/(\d{4}-\d{2}-\d{2})\/[^/]+$/,
  /^\/workout\/(\d{4}-\d{2}-\d{2})$/,
  /^\/food\/new\/(\d{4}-\d{2}-\d{2})\/[^/]+$/,
  /^\/food\/[^/]+\/edit\/(\d{4}-\d{2}-\d{2})\/[^/]+$/,
  /^\/food\/[^/]+\/(\d{4}-\d{2}-\d{2})\/[^/]+$/,
]

export function routeDate(pathname: string): string | null {
  for (const pattern of DATED_ROUTES) {
    const match = pathname.match(pattern)
    const date = match?.[1]
    if (date && isISODate(date)) return date
  }
  return null
}

/** Home and any route whose date is the current today are "following today". Past dates are not. */
export function routeFollowsToday(pathname: string, today: string): boolean {
  if (pathname === '/' || pathname === '') return true
  const date = routeDate(pathname)
  return date != null && date === today
}

export function nextActiveDate(activeDate: string, previousToday: string, nextToday: string): string {
  if (previousToday === nextToday) return activeDate
  return activeDate === previousToday ? nextToday : activeDate
}

export function msUntilNextLocalMidnight(now = new Date()): number {
  const next = new Date(now)
  next.setHours(24, 0, 0, 0)
  return Math.max(1000, next.getTime() - now.getTime())
}

/**
 * When the calendar day rolls and the open route was today, return the same route on the new day.
 * `/` stays put (it always means today). A manually opened past date returns null.
 */
export function advanceFollowingRoute(pathname: string, previousToday: string, nextToday: string): string | null {
  if (!previousToday || previousToday === nextToday) return null
  if (pathname === '/' || pathname === '') return null
  if (!routeFollowsToday(pathname, previousToday)) return null
  const date = routeDate(pathname)
  if (!date) return null
  return replaceRouteDate(pathname, date, nextToday)
}

function replaceRouteDate(pathname: string, date: string, next: string): string {
  const edit = pathname.match(/^(\/food\/[^/]+\/edit\/)(\d{4}-\d{2}-\d{2})(\/[^/]+)$/)
  if (edit && edit[2] === date) return `${edit[1]}${next}${edit[3]}`
  const created = pathname.match(/^(\/food\/new\/)(\d{4}-\d{2}-\d{2})(\/[^/]+)$/)
  if (created && created[2] === date) return `${created[1]}${next}${created[3]}`
  const food = pathname.match(/^(\/food\/[^/]+\/)(\d{4}-\d{2}-\d{2})(\/[^/]+)$/)
  if (food && food[2] === date) return `${food[1]}${next}${food[3]}`
  const generic = pathname.match(/^(\/(?:day|breakdown|add|scan|copy|workout)\/)(\d{4}-\d{2}-\d{2})(.*)$/)
  if (generic && generic[2] === date) return `${generic[1]}${next}${generic[3]}`
  return pathname
}
