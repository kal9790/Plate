/** Only `ideal` on the first try. Bare strings and `exact`/`min` can make iOS reject the camera. */
export const CAMERA_CONSTRAINTS: MediaStreamConstraints[] = [
  {
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  },
  { audio: false, video: { facingMode: 'environment' } },
  { audio: false, video: true },
]

export function errorName(error: unknown): string {
  if (error instanceof DOMException || error instanceof Error) return error.name
  return ''
}

export function errorMessage(error: unknown): string {
  if (error instanceof DOMException || error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return ''
}

/** Constraint failures are worth a simpler getUserMedia call. Permission failures are not. */
export function isRetryableConstraintError(error: unknown): boolean {
  const name = errorName(error)
  const message = errorMessage(error).toLowerCase()
  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError' ||
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    name === 'NotReadableError' ||
    name === 'TrackStartError'
  ) {
    return false
  }
  return (
    name === 'OverconstrainedError' ||
    name === 'ConstraintNotSatisfiedError' ||
    name === 'NotSupportedError' ||
    message.includes('overconstrained') ||
    message.includes('constraint')
  )
}

export async function openCamera(
  request: (constraints: MediaStreamConstraints) => Promise<MediaStream>,
): Promise<MediaStream> {
  let lastError: unknown
  for (let index = 0; index < CAMERA_CONSTRAINTS.length; index += 1) {
    const constraints = CAMERA_CONSTRAINTS[index]
    if (!constraints) continue
    try {
      return await request(constraints)
    } catch (error) {
      lastError = error
      const canRetry = index < CAMERA_CONSTRAINTS.length - 1 && isRetryableConstraintError(error)
      if (!canRetry) throw error
    }
  }
  throw lastError
}
