import { describe, expect, it } from 'vitest'
import { cameraErrorMessage } from '../lib/cameraError'
import { CAMERA_CONSTRAINTS, isRetryableConstraintError, openCamera } from '../lib/cameraStart'

function namedError(name: string, message: string): Error {
  const error = new Error(message)
  error.name = name
  return error
}

describe('camera start', () => {
  it('asks for an ideal 1080p back camera before simpler constraints', () => {
    const [first, second, third] = CAMERA_CONSTRAINTS
    expect(first).toEqual({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    })
    expect(second).toEqual({ audio: false, video: { facingMode: 'environment' } })
    expect(third).toEqual({ audio: false, video: true })
    const video = first?.video
    expect(typeof video === 'object' && video && 'exact' in video).toBe(false)
  })

  it('retries an overconstrained camera and then keeps the stream', async () => {
    const seen: MediaStreamConstraints[] = []
    const stream = { id: 'ok' } as unknown as MediaStream
    const opened = await openCamera(async (constraints) => {
      seen.push(constraints)
      if (seen.length === 1) throw namedError('OverconstrainedError', 'width')
      return stream
    })
    expect(opened).toBe(stream)
    expect(seen).toHaveLength(2)
    expect(seen[1]).toEqual(CAMERA_CONSTRAINTS[1])
  })

  it('falls through to any camera when the back camera is also rejected', async () => {
    const seen: MediaStreamConstraints[] = []
    await openCamera(async (constraints) => {
      seen.push(constraints)
      if (seen.length < 3) throw namedError('NotSupportedError', 'facingMode constraint')
      return { id: 'user' } as unknown as MediaStream
    })
    expect(seen.map((item) => item.video)).toEqual([
      CAMERA_CONSTRAINTS[0]?.video,
      CAMERA_CONSTRAINTS[1]?.video,
      true,
    ])
  })

  it('does not retry when permission is denied', async () => {
    let calls = 0
    await expect(
      openCamera(async () => {
        calls += 1
        throw namedError('NotAllowedError', 'denied')
      }),
    ).rejects.toMatchObject({ name: 'NotAllowedError' })
    expect(calls).toBe(1)
    expect(isRetryableConstraintError(namedError('NotAllowedError', 'denied'))).toBe(false)
  })

  it('shows the real error name and message under the summary', () => {
    const text = cameraErrorMessage(namedError('AbortError', 'The play() request was interrupted'))
    expect(text.startsWith('The camera did not start. Type the barcode instead.')).toBe(true)
    expect(text).toContain('AbortError: The play() request was interrupted')
  })
})
