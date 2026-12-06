import type { LogEntry, LogUnit } from './types'

export function formatNumber(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—'
  const factor = 10 ** digits
  const rounded = Math.round(value * factor) / factor
  if (Number.isInteger(rounded)) return rounded.toLocaleString('en-US')
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatGrams(value: number): string {
  return formatNumber(value, 1)
}

export function formatKcal(value: number): string {
  return formatNumber(value, 0)
}

export function formatMg(value: number): string {
  return formatNumber(value, 0)
}

export function pluralize(count: number, label: string): string {
  const clean = label.trim() || 'serving'
  if (Math.abs(count - 1) < 0.001) return clean
  if (/s$/i.test(clean)) return clean
  if (/[^aeiou]y$/i.test(clean)) return `${clean.slice(0, -1)}ies`
  return `${clean}s`
}

export function quantityLabel(quantity: number, unit: LogUnit, servingLabel: string): string {
  if (unit === 'g') return `${formatGrams(quantity)} g`
  return `${formatGrams(quantity)} ${pluralize(quantity, servingLabel || 'serving')}`
}

export function entryAmountLabel(entry: Pick<LogEntry, 'quantity' | 'unit' | 'servingLabel' | 'gramsPerServing'>): string {
  const base = quantityLabel(entry.quantity, entry.unit, entry.servingLabel)
  if (entry.unit === 'serving' && entry.gramsPerServing && entry.gramsPerServing > 0) {
    return `${base} · ${formatGrams(entry.quantity * entry.gramsPerServing)} g`
  }
  return base
}
