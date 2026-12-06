export type PixelRect = {
  x: number
  y: number
  width: number
  height: number
}

export type ScanAttempt = {
  scope: 'aim' | 'full'
  rotate: 0 | 90
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function clampRect(rect: PixelRect, maxWidth: number, maxHeight: number): PixelRect {
  const x = clamp(rect.x, 0, Math.max(0, maxWidth - 1))
  const y = clamp(rect.y, 0, Math.max(0, maxHeight - 1))
  const right = clamp(rect.x + rect.width, x + 1, maxWidth)
  const bottom = clamp(rect.y + rect.height, y + 1, maxHeight)
  return { x, y, width: right - x, height: bottom - y }
}

function coverMap(
  elementWidth: number,
  elementHeight: number,
  contentWidth: number,
  contentHeight: number,
  aim: PixelRect,
): PixelRect {
  const scale = Math.max(elementWidth / contentWidth, elementHeight / contentHeight)
  const offsetX = (contentWidth * scale - elementWidth) / 2
  const offsetY = (contentHeight * scale - elementHeight) / 2
  return clampRect(
    {
      x: (aim.x + offsetX) / scale,
      y: (aim.y + offsetY) / scale,
      width: aim.width / scale,
      height: aim.height / scale,
    },
    contentWidth,
    contentHeight,
  )
}

function aspectsFlipped(
  elementWidth: number,
  elementHeight: number,
  sourceWidth: number,
  sourceHeight: number,
): boolean {
  const elementPortrait = elementHeight > elementWidth
  const sourcePortrait = sourceHeight > sourceWidth
  return elementPortrait !== sourcePortrait
}

/**
 * Map the on-screen aim box to pixels in the camera bitmap.
 * `object-cover` crops the bitmap, so the barcode is a larger share of the
 * aim box than of the full frame. A landscape sensor shown in a portrait
 * preview is treated as rotated 90° clockwise, which is what iOS does.
 */
export function mapAimToSource(input: {
  elementWidth: number
  elementHeight: number
  sourceWidth: number
  sourceHeight: number
  aim: PixelRect
}): PixelRect {
  const { elementWidth, elementHeight, sourceWidth, sourceHeight, aim } = input
  if (elementWidth <= 0 || elementHeight <= 0 || sourceWidth <= 0 || sourceHeight <= 0) {
    return { x: 0, y: 0, width: Math.max(1, sourceWidth), height: Math.max(1, sourceHeight) }
  }
  if (!aspectsFlipped(elementWidth, elementHeight, sourceWidth, sourceHeight)) {
    return coverMap(elementWidth, elementHeight, sourceWidth, sourceHeight, aim)
  }
  const upright = coverMap(elementWidth, elementHeight, sourceHeight, sourceWidth, aim)
  return clampRect(
    {
      x: upright.y,
      y: sourceHeight - (upright.x + upright.width),
      width: upright.height,
      height: upright.width,
    },
    sourceWidth,
    sourceHeight,
  )
}

export function aimRectFromBoxes(video: PixelRect, aim: PixelRect): PixelRect {
  const x = aim.x - video.x
  const y = aim.y - video.y
  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
    width: Math.max(1, aim.width),
    height: Math.max(1, aim.height),
  }
}

/** Aim box first, upright then sideways, then the whole frame. */
export function attemptsForTick(tick: number): ScanAttempt[] {
  const attempts: ScanAttempt[] = [
    { scope: 'aim', rotate: 0 },
    { scope: 'aim', rotate: 90 },
    { scope: 'full', rotate: 0 },
  ]
  if (tick % 2 === 1) attempts.push({ scope: 'full', rotate: 90 })
  return attempts
}

export type ZoomRange = { min?: number; max?: number }

/** About 2x, so a code held 6–8 inches away fills the frame. Clamped to the lens. */
export function preferredZoom(range: ZoomRange | undefined, target = 2): number | null {
  if (!range || typeof range.max !== 'number' || !Number.isFinite(range.max)) return null
  const min = typeof range.min === 'number' && Number.isFinite(range.min) ? range.min : 1
  if (range.max <= 1 || range.max < min) return null
  const zoom = Math.min(range.max, Math.max(min, target))
  if (!Number.isFinite(zoom) || zoom <= 1) return null
  return zoom
}

export function supportsContinuousFocus(modes: readonly string[] | undefined): boolean {
  return Array.isArray(modes) && modes.includes('continuous')
}

export function supportsTorch(torch: boolean | undefined): boolean {
  return torch === true
}

export function isIgnorableScanError(error: unknown): boolean {
  const name = error instanceof Error ? error.name : ''
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  return /notfound/i.test(name) || /not found/i.test(message) || /no barcode/i.test(message)
}

export function scanErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const trimmed = message.replace(/\s+/g, ' ').trim()
  if (!trimmed) return 'The scanner hit an error and is trying again.'
  return trimmed.length > 180 ? `${trimmed.slice(0, 177)}…` : trimmed
}
