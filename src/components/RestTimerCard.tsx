import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import { Button } from './ui/button'
import {
  REST_PRESETS,
  beginRest,
  chooseRestPreset,
  formatRest,
  idleRestTimer,
  pauseRestTimer,
  resetRestTimer,
  resumeOrStart,
  skipRestTimer,
  syncRestTimer,
  type RestTimer,
} from '../lib/restTimer'
import { cn } from '../lib/utils'

export type RestTimerHandle = { begin: () => void }

export const RestTimerCard = forwardRef<RestTimerHandle>(function RestTimerCard(_props, ref) {
  const [timer, setTimer] = useState<RestTimer>(() => idleRestTimer(90))

  useImperativeHandle(ref, () => ({
    begin: () => setTimer((current) => beginRest(current, Date.now())),
  }))

  useEffect(() => {
    const sync = () => setTimer((current) => syncRestTimer(current, Date.now()))
    const id = window.setInterval(sync, 250)
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])

  const label = timer.remainingMs <= 0 && !timer.running ? 'Rest over' : formatRest(timer.remainingMs)

  return (
    <section className="rounded-3xl border border-line bg-elev px-4 py-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Rest</h2>
        <p className="font-display text-5xl leading-none tracking-tight">{label}</p>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1 rounded-2xl bg-line/70 p-1">
        {REST_PRESETS.map((seconds) => (
          <button
            key={seconds}
            type="button"
            aria-pressed={timer.presetSec === seconds}
            onClick={() => setTimer((current) => chooseRestPreset(syncRestTimer(current, Date.now()), seconds))}
            className={cn('h-10 rounded-xl text-sm font-semibold', timer.presetSec === seconds ? 'bg-ink text-bg' : 'text-muted')}
          >
            {seconds}s
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        <Button className="px-2" onClick={() => setTimer((current) => (current.running ? pauseRestTimer(current, Date.now()) : resumeOrStart(current, Date.now())))}>
          {timer.running ? 'Pause' : 'Start'}
        </Button>
        <Button variant="secondary" className="px-2" onClick={() => setTimer((current) => resetRestTimer(syncRestTimer(current, Date.now())))}>
          Reset
        </Button>
        <Button variant="secondary" className="px-2" onClick={() => setTimer((current) => skipRestTimer(syncRestTimer(current, Date.now())))}>
          Skip
        </Button>
        <Button variant="secondary" className="px-2" onClick={() => setTimer((current) => beginRest(current, Date.now()))}>
          Again
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">Checking off a set starts the timer. It keeps time if the phone locks.</p>
    </section>
  )
})
