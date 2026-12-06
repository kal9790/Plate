import { errorMessage, errorName } from './cameraStart'

export function cameraErrorMessage(error: unknown): string {
  const name = errorName(error)
  let summary = 'The camera did not start. Type the barcode instead.'
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    summary = 'Camera permission is blocked. Allow Camera for Safari, or type the barcode.'
  } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    summary = 'No camera is available. Type the barcode instead.'
  } else if (name === 'NotReadableError' || name === 'TrackStartError') {
    summary = 'The camera is in use by another app. Type the barcode instead.'
  } else if (name === 'SecurityError') {
    summary = 'The camera needs a secure page (https). Type the barcode instead.'
  } else if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    summary = 'The camera rejected those settings. Type the barcode instead.'
  }
  const detail = errorMessage(error).replace(/\s+/g, ' ').trim()
  const label = [name, detail].filter(Boolean).join(': ')
  if (!label || summary.includes(label)) return summary
  return `${summary}\n${label}`
}
