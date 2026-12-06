import { isISODate, todayISO } from './dates'
import type { DayActivity, Settings, Workout } from './types'

const LB_PER_KG = 2.2046226218

export function kgToLb(kg: number): number {
  return kg * LB_PER_KG
}

export function lbToKg(lb: number): number {
  return lb / LB_PER_KG
}

export function effectiveCalorieTarget(settings: Settings, activity: DayActivity | null): number | null {
  if (settings.calorieTarget == null) return null
  const burned = activity?.activeKcal
  if (!settings.addActiveCalories || burned == null || burned <= 0) return settings.calorieTarget
  return settings.calorieTarget + burned
}

export type WeightPoint = { date: string; weightKg: number }

export function weightTrend(points: WeightPoint[]): {
  latest: WeightPoint
  earlier: WeightPoint | null
  changeKg: number | null
} | null {
  const sorted = points.filter((point) => Number.isFinite(point.weightKg)).sort((a, b) => a.date.localeCompare(b.date))
  const latest = sorted.at(-1)
  if (!latest) return null
  const earlier = sorted.length > 1 ? sorted[0] : null
  return {
    latest,
    earlier: earlier ?? null,
    changeKg: earlier ? latest.weightKg - earlier.weightKg : null,
  }
}

/** Pull a Plate activity payload out of clipboard text or a Plate URL. */
export function extractActivityText(raw: string): string {
  const trimmed = raw.trim()
  const fromUrl = trimmed.match(/#\/activity\?d=([^&\s]+)/)
  if (fromUrl?.[1]) return decodeURIComponent(fromUrl[1])
  if (trimmed.startsWith('plate-activity:')) {
    return decodeBase64Url(trimmed.slice('plate-activity:'.length).trim())
  }
  return trimmed
}

export function parseActivityPayload(raw: string, now = Date.now()): DayActivity {
  try {
    const text = normalizeActivityText(extractActivityText(raw)).trim()
    if (!text) throw new Error("That isn't a Plate activity update.")
    if (text.startsWith('{')) return activityFromJson(JSON.parse(text) as unknown, now)
    if (text.includes('plate-activity/1')) return activityFromLines(text, now)
    throw new Error("That isn't a Plate activity update.")
  } catch (error) {
    const message = error instanceof SyntaxError ? "That isn't a Plate activity update." : error instanceof Error ? error.message : "That isn't a Plate activity update."
    if (message.includes('Pasted:')) throw error instanceof Error ? error : new Error(message)
    throw new Error(`${message} Pasted: ${previewPastedText(raw)}`)
  }
}

/** First ~200 characters of a paste, with invisible characters written out. */
export function previewPastedText(raw: string, limit = 200): string {
  const slice = Array.from(raw).slice(0, limit).join('')
  let out = ''
  for (const char of slice) {
    const code = char.codePointAt(0) ?? 0
    if (char === '\n') out += '\\n'
    else if (char === '\r') out += '\\r'
    else if (char === '\t') out += '\\t'
    else if (char === ' ') out += ' '
    else if (isInvisible(code)) out += `\\u${code.toString(16).padStart(4, '0')}`
    else out += char
  }
  if (Array.from(raw).length > limit) out += '…'
  return out
}

export function encodeActivityText(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '')
}

function decodeBase64Url(value: string): string {
  const pad = value.length % 4 === 0 ? '' : '='.repeat(4 - (value.length % 4))
  const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/') + pad)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function activityFromJson(value: unknown, now: number): DayActivity {
  if (!value || typeof value !== 'object') throw new Error("That isn't a Plate activity update.")
  const record = value as Record<string, unknown>
  const date = typeof record.date === 'string' ? record.date : ''
  if (!isISODate(date)) throw new Error('The activity update needs a date like 2026-11-18.')
  const workouts = Array.isArray(record.workouts) ? record.workouts.map(workoutFromJson) : []
  return finishActivity(
    {
      date,
      activeKcal: numberOrNull(record.active),
      restingKcal: numberOrNull(record.resting),
      steps: numberOrNull(record.steps),
      weightKg: weightFromParts(numberOrNull(record.weightKg), numberOrNull(record.weightLb)),
      workouts,
    },
    now,
  )
}

function workoutFromJson(value: unknown): Workout {
  if (!value || typeof value !== 'object') return { type: 'Workout', minutes: 0, kcal: null }
  const record = value as Record<string, unknown>
  const type = typeof record.type === 'string' && record.type.trim() ? record.type.trim() : 'Workout'
  const minutes = numberOrNull(record.minutes) ?? numberOrNull(record.min) ?? 0
  return { type, minutes, kcal: numberOrNull(record.kcal) }
}

const FIELD_KEYS = ['date', 'active', 'resting', 'steps', 'weightkg', 'weightlb', 'workout'] as const
type FieldKey = (typeof FIELD_KEYS)[number]

function activityFromLines(text: string, now: number): DayActivity {
  const fields: Record<Exclude<FieldKey, 'workout'>, string[]> = {
    date: [],
    active: [],
    resting: [],
    steps: [],
    weightkg: [],
    weightlb: [],
  }
  const workoutLines: string[] = []
  let current: FieldKey | null = null

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || /^plate-activity\//i.test(trimmed)) continue
    const match = trimmed.match(/^(date|active|resting|steps|weightkg|weightlb|workout)\b[:\s]*(.*)$/i)
    if (match) {
      const key = match[1].toLowerCase() as FieldKey
      current = key
      const rest = (match[2] ?? '').trim()
      if (!rest) continue
      if (key === 'workout') workoutLines.push(rest)
      else fields[key].push(rest)
      continue
    }
    if (current === 'workout') {
      if (workoutLines.length === 0) workoutLines.push(trimmed)
      else workoutLines[workoutLines.length - 1] += ` ${trimmed}`
    } else if (current) {
      fields[current].push(trimmed)
    }
  }

  const date = parseFlexibleDate(fields.date.at(-1) ?? '') ?? todayISO(new Date(now))
  return finishActivity(
    {
      date,
      activeKcal: roundHealth(firstHealthNumber(fields.active)),
      restingKcal: roundHealth(firstHealthNumber(fields.resting)),
      steps: roundHealth(firstHealthNumber(fields.steps)),
      weightKg: weightFromParts(firstHealthNumber(fields.weightkg), firstHealthNumber(fields.weightlb)),
      workouts: workoutLines.map((line) => workoutFromLine(line.split(/\s+/).filter(Boolean))),
    },
    now,
  )
}

function normalizeActivityText(value: string): string {
  return value
    .replace(/\u200B|\u200C|\u200D|\u2060|\uFEFF|\uFFFC/g, '')
    .replace(/[\u2028\u2029\u0085]/g, '\n')
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, '-')
}

function isInvisible(code: number): boolean {
  return (
    code < 32 ||
    code === 0x7f ||
    code === 0xa0 ||
    code === 0xad ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x2060 ||
    code === 0xfeff ||
    code === 0xfffc ||
    (code >= 0x2000 && code <= 0x200f) ||
    (code >= 0x202a && code <= 0x202e)
  )
}

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

function parseFlexibleDate(value: string): string | null {
  const text = value.trim()
  if (!text) return null
  const found: string[] = []
  const pattern =
    /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b|\b([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{4})\b/gi
  for (const match of text.matchAll(pattern)) {
    const iso = match[1]
      ? isoFromParts(match[1], match[2], match[3])
      : match[4]
        ? isoFromMonthDay(match[6], match[4], match[5])
        : match[7]
          ? isoFromMonthName(match[9], MONTH_INDEX[match[7].toLowerCase()], match[8])
          : isoFromMonthName(match[12], MONTH_INDEX[(match[11] ?? '').toLowerCase()], match[10])
    if (iso) found.push(iso)
  }
  return found.at(-1) ?? null
}

function isoFromMonthDay(year: string, first: string, second: string): string | null {
  const a = Number(first)
  const b = Number(second)
  if (a > 12 && b <= 12) return isoFromParts(year, second, first)
  return isoFromParts(year, first, second)
}

function isoFromMonthName(year: string | undefined, month: number | undefined, day: string | undefined): string | null {
  if (!year || !month || !day) return null
  return isoFromParts(year, String(month), day)
}

function isoFromParts(year: string, month: string, day: string): string | null {
  const iso = `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  return isISODate(iso) ? iso : null
}

function firstHealthNumber(lines: string[]): number | null {
  const numbers = lines.flatMap(numbersIn)
  if (numbers.length === 0) return null
  return numbers.find((value) => value !== 0) ?? 0
}

function roundHealth(value: number | null): number | null {
  if (value == null) return null
  return Math.round(value)
}

function numbersIn(value: string): number[] {
  const cleaned = value.replace(
    /\b(kilocalories|kilograms|kilogram|calories|calorie|pounds|pound|counts|count|steps|step|kcal|kgs|kg|lbs|lb|cals|cal)\b/gi,
    ' ',
  )
  const matches = cleaned.match(/-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?/g) ?? []
  return matches.flatMap((match) => {
    const parsed = Number(match.replaceAll(',', ''))
    return Number.isFinite(parsed) ? [parsed] : []
  })
}

function lastNumber(value: string): number | null {
  return numbersIn(value).at(-1) ?? null
}

function workoutFromLine(parts: string[]): Workout {
  const cleaned = parts.filter((part) => !/^(kilocalories|calories|calorie|cals|kcal|cal|minutes|minute|mins|min)$/i.test(part))
  if (cleaned.length === 0) return { type: 'Workout', minutes: 0, kcal: null }
  const last = lastNumber(cleaned.at(-1) ?? '')
  const previous = cleaned.length >= 2 ? lastNumber(cleaned.at(-2) ?? '') : null
  if (last != null && previous != null) {
    return { type: cleaned.slice(0, -2).join(' ') || 'Workout', minutes: previous, kcal: last }
  }
  if (last != null) {
    return { type: cleaned.slice(0, -1).join(' ') || 'Workout', minutes: last, kcal: null }
  }
  return { type: cleaned.join(' '), minutes: 0, kcal: null }
}

function finishActivity(
  draft: Omit<DayActivity, 'updatedAt'>,
  now: number,
): DayActivity {
  const hasNumber =
    draft.activeKcal != null ||
    draft.restingKcal != null ||
    draft.steps != null ||
    draft.weightKg != null ||
    draft.workouts.length > 0
  if (!hasNumber) throw new Error('This activity update has no health numbers.')
  return { ...draft, updatedAt: now }
}

function weightFromParts(kg: number | null, lb: number | null): number | null {
  if (kg != null) return kg
  if (lb != null) return lbToKg(lb)
  return null
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && value.trim() !== '-') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}
