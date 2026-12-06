import { describe, expect, it } from 'vitest'
import {
  aimRectFromBoxes,
  attemptsForTick,
  isIgnorableScanError,
  mapAimToSource,
  preferredZoom,
  scanErrorMessage,
  supportsContinuousFocus,
  supportsTorch,
} from '../lib/scanGeometry'

describe('scan geometry', () => {
  it('maps the aim box through object-cover into the center of a matching frame', () => {
    const region = mapAimToSource({
      elementWidth: 400,
      elementHeight: 300,
      sourceWidth: 1920,
      sourceHeight: 1080,
      aim: { x: 0, y: 0, width: 400, height: 300 },
    })
    expect(region.y).toBeCloseTo(0)
    expect(region.height).toBeCloseTo(1080)
    expect(region.width).toBeLessThan(1920)
    expect(region.x).toBeGreaterThan(0)
    expect(region.x + region.width).toBeLessThanOrEqual(1920)
  })

  it('keeps a portrait aim inside a landscape sensor buffer', () => {
    const region = mapAimToSource({
      elementWidth: 300,
      elementHeight: 400,
      sourceWidth: 1920,
      sourceHeight: 1080,
      aim: { x: 32, y: 32, width: 236, height: 336 },
    })
    expect(region.x).toBeGreaterThanOrEqual(0)
    expect(region.y).toBeGreaterThanOrEqual(0)
    expect(region.x + region.width).toBeLessThanOrEqual(1920)
    expect(region.y + region.height).toBeLessThanOrEqual(1080)
    expect(region.width).toBeGreaterThan(100)
    expect(region.height).toBeGreaterThan(100)
  })

  it('measures the aim box relative to the video element', () => {
    const aim = aimRectFromBoxes(
      { x: 10, y: 20, width: 300, height: 400 },
      { x: 42, y: 52, width: 236, height: 336 },
    )
    expect(aim).toEqual({ x: 32, y: 32, width: 236, height: 336 })
  })

  it('tries the aim upright and sideways before the full frame', () => {
    expect(attemptsForTick(0)).toEqual([
      { scope: 'aim', rotate: 0 },
      { scope: 'aim', rotate: 90 },
      { scope: 'full', rotate: 0 },
    ])
    expect(attemptsForTick(1).at(-1)).toEqual({ scope: 'full', rotate: 90 })
  })

  it('clamps zoom to about 2x and only enables focus and torch when advertised', () => {
    expect(preferredZoom({ min: 1, max: 5 })).toBe(2)
    expect(preferredZoom({ min: 1, max: 1.4 })).toBe(1.4)
    expect(preferredZoom({ min: 3, max: 6 })).toBe(3)
    expect(preferredZoom({ min: 1, max: 1 })).toBeNull()
    expect(preferredZoom(undefined)).toBeNull()
    expect(supportsContinuousFocus(['manual', 'continuous'])).toBe(true)
    expect(supportsContinuousFocus(['manual'])).toBe(false)
    expect(supportsTorch(true)).toBe(true)
    expect(supportsTorch(undefined)).toBe(false)
  })

  it('ignores not-found misses and surfaces other scanner errors', () => {
    expect(isIgnorableScanError(new Error('NotFoundException: no barcode'))).toBe(true)
    const crashed = new Error('Wasm compile failed')
    crashed.name = 'RuntimeError'
    expect(isIgnorableScanError(crashed)).toBe(false)
    expect(scanErrorMessage(crashed)).toBe('Wasm compile failed')
    expect(scanErrorMessage('')).toBe('The scanner hit an error and is trying again.')
  })
})
