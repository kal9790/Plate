export function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export function asText(value: unknown): string {
  if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim()
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .join(', ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  return ''
}

export function tidyName(name: string): string {
  const trimmed = name.replace(/\s+/g, ' ').trim()
  if (trimmed.length > 8 && trimmed === trimmed.toUpperCase()) {
    return trimmed.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
  }
  return trimmed
}
