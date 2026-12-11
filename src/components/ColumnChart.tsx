import { Link } from 'react-router-dom'
import { formatShortDate, formatWeekdayShort } from '../lib/dates'
import { dayPath } from '../lib/routes'
import { cn } from '../lib/utils'

export type ChartPoint = {
  date: string
  value: number
  over?: boolean
}

type ColumnChartProps = {
  points: ChartPoint[]
  target?: number | null
  tone: 'protein' | 'sat' | 'ink'
  unitLabel: string
  dense?: boolean
  axis?: 'weekday' | 'ends'
}

export function ColumnChart({ points, target, tone, unitLabel, dense = false, axis = 'weekday' }: ColumnChartProps) {
  const peak = Math.max(target ?? 0, ...points.map((point) => point.value), 1)
  const max = peak * 1.08
  const targetBottom = target != null && target > 0 ? Math.min(100, (target / max) * 100) : null
  return (
    <div>
      <div className="relative h-36">
        {targetBottom != null ? (
          <div
            className="pointer-events-none absolute right-0 left-0 border-t border-dashed border-ink/35"
            style={{ bottom: `${targetBottom}%` }}
          />
        ) : null}
        <div className={cn('absolute inset-0 flex items-end', dense ? 'gap-px' : 'gap-1.5')}>
          {points.map((point, index) => {
            const height = Math.max(point.value > 0 ? 3 : 0, (point.value / max) * 100)
            const color = point.over ? 'bg-over' : tone === 'protein' ? 'bg-protein' : tone === 'sat' ? 'bg-sat' : 'bg-ink/70'
            return (
              <Link
                key={`${point.date}-${index}`}
                to={dayPath(point.date)}
                aria-label={`${formatShortDate(point.date)}: ${point.value} ${unitLabel}`}
                className="flex h-full min-w-0 flex-1 items-end rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-protein"
              >
                <span className={cn('block w-full rounded-t-sm', color)} style={{ height: `${height}%` }} />
              </Link>
            )
          })}
        </div>
      </div>
      {dense || axis === 'ends' ? (
        <div className="mt-1 flex justify-between text-[11px] text-muted">
          <span>{points[0] ? formatShortDate(points[0].date) : ''}</span>
          <span>{points.at(-1) ? formatShortDate(points.at(-1)!.date) : ''}</span>
        </div>
      ) : (
        <div className="mt-1 flex gap-1.5 text-[11px] text-muted">
          {points.map((point) => (
            <span key={point.date} className="flex-1 text-center">
              {formatWeekdayShort(point.date)}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
