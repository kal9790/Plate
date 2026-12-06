import { describe, expect, it } from 'vitest'
import { formatBuildStamp, shortCommit } from '../lib/buildInfo'
import { shouldReloadForUpdate } from '../lib/pwaUpdate'

describe('app updates', () => {
  it('reloads once when a new worker replaces one that was already running', () => {
    expect(shouldReloadForUpdate(true, false)).toBe(true)
    expect(shouldReloadForUpdate(true, true)).toBe(false)
    expect(shouldReloadForUpdate(false, false)).toBe(false)
  })

  it('shows a short commit and an Eastern Time build stamp', () => {
    expect(shortCommit('a0da1182a92ae3579be889183c0f555b5cee04d9')).toBe('a0da118')
    expect(shortCommit('')).toBe('dev')
    expect(shortCommit(undefined)).toBe('dev')
    expect(formatBuildStamp('2026-11-18T23:51:00.000Z')).toBe('Nov 18, 2026, 6:51 PM ET')
    expect(formatBuildStamp(undefined)).toBe('Not a production build')
  })
})