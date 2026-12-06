import { cn } from '../lib/utils'

type MeterProps = {
  value: number
  max: number
  tick?: number
  tone: 'protein' | 'sat' | 'over' | 'ink'
}

const fillClass: Record<MeterProps['tone'], string> = {
  protein: 'bg-protein',
  sat: 'bg-sat',
  over: 'bg-over',
  ink: 'bg-ink',
}

export function Meter({ value, max, tick, tone }: MeterProps) {
  const safeMax = max > 0 ? max : 1
  const width = Math.max(0, Math.min(100, (Math.max(0, value) / safeMax) * 100))
  const tickLeft = tick == null ? null : Math.max(0, Math.min(100, (tick / safeMax) * 100))
  return (
    <div className="relative h-3 overflow-hidden rounded-full bg-line" role="presentation">
      <div className={cn('absolute inset-y-0 left-0 rounded-full', fillClass[tone])} style={{ width: `${width}%` }} />
      {tickLeft != null ? (
        <div className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-ink/80" style={{ left: `calc(${tickLeft}% - 1px)` }} />
      ) : null}
    </div>
  )
}
