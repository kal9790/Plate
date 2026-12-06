import { useEffect, useState } from 'react'
import { formatGrams } from '../lib/format'
import { cn } from '../lib/utils'
import type { LogUnit } from '../lib/types'

type QuantityFieldProps = {
  quantity: number
  unit: LogUnit
  servingLabel: string
  gramsAvailable: boolean
  servingAvailable: boolean
  onQuantity: (quantity: number) => void
  onUnit: (unit: LogUnit) => void
}

export function QuantityField({
  quantity,
  unit,
  servingLabel,
  gramsAvailable,
  servingAvailable,
  onQuantity,
  onUnit,
}: QuantityFieldProps) {
  const step = unit === 'g' ? 10 : 0.5
  const [text, setText] = useState(() => formatGrams(quantity))

  useEffect(() => {
    setText(formatGrams(quantity))
  }, [quantity, unit])

  function commit(raw: string) {
    const next = Number(raw)
    if (!Number.isFinite(next) || next < 0) {
      setText(formatGrams(quantity))
      return
    }
    onQuantity(Math.round(next * 100) / 100)
  }

  function stepBy(delta: number) {
    const current = Number(text)
    const base = Number.isFinite(current) && current >= 0 ? current : quantity
    onQuantity(Math.max(0, Math.round((base + delta) * 100) / 100))
  }

  return (
    <div>
      {gramsAvailable && servingAvailable ? (
        <div className="grid grid-cols-2 gap-2">
          <UnitButton pressed={unit === 'g'} onClick={() => onUnit('g')}>
            Grams
          </UnitButton>
          <UnitButton pressed={unit === 'serving'} onClick={() => onUnit('serving')}>
            {servingLabel || 'Serving'}
          </UnitButton>
        </div>
      ) : (
        <p className="text-sm text-muted">{unit === 'g' ? 'Logged in grams' : `Logged in ${servingLabel || 'servings'}`}</p>
      )}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          className="size-14 rounded-2xl border border-line bg-elev text-2xl"
          aria-label="Decrease amount"
          onClick={() => stepBy(-step)}
        >
          −
        </button>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Amount</span>
          <input
            inputMode="decimal"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={() => commit(text)}
            className="h-14 w-full rounded-2xl border border-line bg-elev text-center font-display text-3xl outline-none focus-visible:ring-2 focus-visible:ring-protein"
          />
        </label>
        <button
          type="button"
          className="size-14 rounded-2xl border border-line bg-elev text-2xl"
          aria-label="Increase amount"
          onClick={() => stepBy(step)}
        >
          +
        </button>
      </div>
    </div>
  )
}

function UnitButton({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'h-12 rounded-2xl border px-3 text-sm font-semibold',
        pressed ? 'border-ink bg-ink text-bg' : 'border-line bg-elev text-ink',
      )}
    >
      {children}
    </button>
  )
}
