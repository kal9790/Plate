import { describe, expect, it } from 'vitest'
import {
  effectiveCalorieTarget,
  encodeActivityText,
  extractActivityText,
  kgToLb,
  lbToKg,
  parseActivityPayload,
  previewPastedText,
  weightTrend,
} from '../lib/activity'
import { todayISO } from '../lib/dates'
import { DEFAULT_SETTINGS } from '../lib/settings'
import type { DayActivity } from '../lib/types'

const sample = `plate-activity/1
date 2026-11-18
active 400
resting 1500
steps 8000
weightLb 160
workout Outdoor Run 30 250
workout Yoga 20
`

describe('activity import', () => {
  it('reads the shortcut text, including pounds and a workout without calories', () => {
    const activity = parseActivityPayload(sample, 5)
    expect(activity.date).toBe('2026-11-18')
    expect(activity.activeKcal).toBe(400)
    expect(activity.restingKcal).toBe(1500)
    expect(activity.steps).toBe(8000)
    expect(activity.weightKg).toBeCloseTo(lbToKg(160))
    expect(activity.workouts).toEqual([
      { type: 'Outdoor Run', minutes: 30, kcal: 250 },
      { type: 'Yoga', minutes: 20, kcal: null },
    ])
    expect(activity.updatedAt).toBe(5)
  })

  it('reads JSON and a base64 clipboard from a Plate link', () => {
    const json = parseActivityPayload('{"date":"2026-11-18","active":400,"weightKg":80}')
    expect(json.activeKcal).toBe(400)
    expect(json.weightKg).toBe(80)
    const encoded = `plate-activity:${encodeActivityText(sample)}`
    expect(parseActivityPayload(encoded).steps).toBe(8000)
    const link = `https://example.com/#/activity?d=${encodeURIComponent(sample)}`
    expect(extractActivityText(link)).toContain('active 400')
    expect(() => parseActivityPayload('hello')).toThrow(/isn't a Plate activity update/)
  })

  it('reads a shortcut paste with unicode breaks, a value list, and units', () => {
    const pasted = [
      'plate-activity/1',
      'date\u00a02026\u201311\u201118',
      'active 100',
      '200',
      '412 kcal',
      'resting 1,500 kcal',
      'steps 8,000',
      'weightLb 160 lb',
      'workout Outdoor Run 30 250 kcal',
    ].join('\u2028')
    const activity = parseActivityPayload(`\uFEFF${pasted}\uFFFC`, Date.UTC(2026, 10, 18, 15))
    expect(activity.date).toBe('2026-11-18')
    expect(activity.activeKcal).toBe(100)
    expect(activity.restingKcal).toBe(1500)
    expect(activity.steps).toBe(8000)
    expect(activity.weightKg).toBeCloseTo(lbToKg(160))
    expect(activity.workouts).toEqual([{ type: 'Outdoor Run', minutes: 30, kcal: 250 }])
  })

  it('accepts common dates and uses today when the date line cannot be read', () => {
    const now = Date.UTC(2026, 10, 18, 15)
    const today = todayISO(new Date(now))
    expect(parseActivityPayload('plate-activity/1\ndate 11/18/2026\nactive 10', now).date).toBe('2026-11-18')
    expect(parseActivityPayload('plate-activity/1\ndate November 18, 2026\nsteps 5', now).date).toBe('2026-11-18')
    expect(parseActivityPayload('plate-activity/1\ndate 18 Nov 2026\nsteps 5', now).date).toBe('2026-11-18')
    expect(parseActivityPayload('plate-activity/1\nactive 10\n20', now)).toMatchObject({ date: today, activeKcal: 10 })
    expect(parseActivityPayload('plate-activity/1\ndate not-a-date\nsteps 5', now).date).toBe(today)
  })

  it('reads a shortcut paste, skipping fill-in zeros and a blank weight', () => {
    const pasted = `plate-activity/1
date
active 321.4
0
resting 1400.6
0
steps 7500
0
weightLb`
    const now = Date.UTC(2026, 10, 18, 15)
    const activity = parseActivityPayload(pasted, now)
    expect(activity.date).toBe(todayISO(new Date(now)))
    expect(activity.activeKcal).toBe(321)
    expect(activity.restingKcal).toBe(1401)
    expect(activity.steps).toBe(7500)
    expect(activity.weightKg).toBeNull()
    expect(parseActivityPayload('plate-activity/1\nactive 0\n0\nsteps 3', now).activeKcal).toBe(0)
    expect(parseActivityPayload('plate-activity/1\nactive 100\n50', now).activeKcal).toBe(100)
  })

  it('shows the pasted text, including invisible characters, when parsing fails', () => {
    const raw = `hello\u2028${'x'.repeat(250)}`
    expect(() => parseActivityPayload(raw)).toThrow(/isn't a Plate activity update/)
    try {
      parseActivityPayload(raw)
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      expect(message).toContain('Pasted: hello\\u2028')
      expect(message.endsWith('…')).toBe(true)
      expect(previewPastedText('a\u00a0b', 10)).toBe('a\\u00a0b')
    }
  })

  it('adds active calories to the target only when the setting is on', () => {
    const activity = { date: '2026-11-18', activeKcal: 500 } as DayActivity
    expect(effectiveCalorieTarget(DEFAULT_SETTINGS, activity)).toBeNull()
    expect(effectiveCalorieTarget({ ...DEFAULT_SETTINGS, calorieTarget: 2200 }, activity)).toBe(2200)
    expect(effectiveCalorieTarget({ ...DEFAULT_SETTINGS, calorieTarget: 2200, addActiveCalories: true }, activity)).toBe(2700)
    expect(effectiveCalorieTarget({ ...DEFAULT_SETTINGS, calorieTarget: 2200, addActiveCalories: true }, null)).toBe(2200)
  })

  it('summarizes a weight change from the earliest imported weight to the latest', () => {
    const trend = weightTrend([
      { date: '2026-11-18', weightKg: 70 },
      { date: '2026-11-01', weightKg: 71 },
    ])
    expect(trend?.latest.date).toBe('2026-11-18')
    expect(trend?.changeKg).toBeCloseTo(-1)
    expect(kgToLb(1)).toBeGreaterThan(2.2)
    expect(weightTrend([])).toBeNull()
  })
})
