const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

export function todayISO(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1)
}

export function isISODate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = parseISODate(value)
  const [year, month, day] = value.split('-').map(Number)
  return date.getFullYear() === year && date.getMonth() === (month ?? 1) - 1 && date.getDate() === day
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso)
  date.setDate(date.getDate() + days)
  return todayISO(date)
}

export function isWeekday(iso: string): boolean {
  const day = parseISODate(iso).getDay()
  return day !== 0 && day !== 6
}

export function dateRange(end: string, days: number): string[] {
  const dates: string[] = []
  for (let index = days - 1; index >= 0; index -= 1) {
    dates.push(addDays(end, -index))
  }
  return dates
}

export function dayTitle(iso: string, today = todayISO()): string {
  if (iso === today) return 'Today'
  if (iso === addDays(today, -1)) return 'Yesterday'
  if (iso === addDays(today, 1)) return 'Tomorrow'
  return WEEKDAYS[parseISODate(iso).getDay()] ?? 'Day'
}

export function formatFullDate(iso: string): string {
  const date = parseISODate(iso)
  const weekday = WEEKDAYS[date.getDay()] ?? 'Day'
  const month = MONTHS[date.getMonth()] ?? 'Month'
  return `${weekday}, ${month} ${date.getDate()}`
}

export function formatShortDate(iso: string): string {
  const date = parseISODate(iso)
  const month = MONTHS_SHORT[date.getMonth()] ?? 'Mon'
  return `${month} ${date.getDate()}`
}

export function formatWeekdayShort(iso: string): string {
  return WEEKDAYS_SHORT[parseISODate(iso).getDay()] ?? ''
}
