import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useStore } from '../context/store'
import { useDay } from '../hooks/useDay'
import {
  foodContributions,
  formatShare,
  nutrientFromSlug,
  nutrientTarget,
  nutrientTitle,
  type NutrientKey,
} from '../lib/breakdown'
import { isISODate } from '../lib/dates'
import { dayPath, entryPath } from '../lib/routes'
import { formatGrams, formatKcal, formatMg } from '../lib/format'
import { addedSugarCoverage } from '../lib/nutrients'
import { cn } from '../lib/utils'

export function BreakdownPage() {
  const params = useParams()
  const key = nutrientFromSlug(params.nutrient)
  const date = params.date ?? ''
  const { settings, setActiveDate } = useStore()
  const { entries } = useDay(date)

  useEffect(() => {
    if (!key) return
    document.title = `${nutrientTitle(key, false)} · Plate`
    if (date) setActiveDate(date)
  }, [date, key, setActiveDate])

  if (!key || !isISODate(date)) {
    return (
      <div className="px-4">
        <PageHeader title="Nutrient" backTo="/" />
        <p className="mt-4 text-sm text-muted">That breakdown is not available.</p>
      </div>
    )
  }

  const addedOnly = key === 'sugar' && addedSugarCoverage(entries.map((entry) => entry.nutrients)) === 'full'
  const title = nutrientTitle(key, addedOnly)
  const target = nutrientTarget(key, settings, date)
  const { total, rows } = foodContributions(entries, key, target?.value ?? null)
  const partialSugar = key === 'sugar' && addedSugarCoverage(entries.map((entry) => entry.nutrients)) === 'partial'
  const tone = key === 'protein' ? 'bg-protein' : key === 'saturatedFat' ? 'bg-sat' : 'bg-ink/70'

  return (
    <div className="px-4">
      <PageHeader
        title={title}
        backTo={dayPath(date)}
        backLabel="Day"
        subtitle={headerLine(key, total, target, partialSugar)}
      />
      {rows.length === 0 ? (
        <p className="mt-5 text-sm text-muted">Nothing logged this day.</p>
      ) : (
        <ul className="mt-4">
          {rows.map((row) => (
            <li key={row.entryId} className="border-b border-line">
              <Link to={entryPath(row.entryId)} className="block py-3">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.name}</span>
                    <span className="block text-sm text-muted">{row.detail}</span>
                  </span>
                  <span className="shrink-0 font-display text-2xl leading-none">{formatAmount(key, row.amount)}</span>
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line">
                  <span
                    className={cn('block h-full rounded-full', tone)}
                    style={{ width: `${Math.min(100, row.shareOfDay * 100)}%` }}
                  />
                </span>
                <span className="mt-1 block text-xs text-muted">
                    {shareLine(row.shareOfDay, row.shareOfTarget, target ? `${formatAmount(key, target.value)} ${target.kind}` : null)}
                  </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function headerLine(
  key: NutrientKey,
  total: number,
  target: { value: number; kind: 'goal' | 'limit' | 'target' } | null,
  partialSugar: boolean,
): string {
  const parts = [formatAmount(key, total)]
  if (target) parts.push(`${formatShare(total / target.value)} of the ${formatAmount(key, target.value)} ${target.kind}`)
  if (partialSugar) parts.push('added sugar when the label has it')
  return parts.join(' · ')
}

function shareLine(shareOfDay: number, shareOfTarget: number | null, targetPhrase: string | null): string {
  const day = `${formatShare(shareOfDay)} of the day`
  if (shareOfTarget == null || !targetPhrase) return day
  return `${day} · ${formatShare(shareOfTarget)} of the ${targetPhrase}`
}

function formatAmount(key: NutrientKey, amount: number): string {
  if (key === 'calories') return `${formatKcal(amount)} kcal`
  if (key === 'sodium') return `${formatMg(amount)} mg`
  return `${formatGrams(amount)}g`
}
