export const REST_PRESETS = [60, 90, 120, 180] as const

export type RestTimer = {
  presetSec: number
  running: boolean
  endsAt: number | null
  remainingMs: number
}

export function idleRestTimer(presetSec = 90): RestTimer {
  return { presetSec, running: false, endsAt: null, remainingMs: presetSec * 1000 }
}

/** Recompute from the end timestamp so a backgrounded iPhone still shows the right rest. */
export function syncRestTimer(timer: RestTimer, now: number): RestTimer {
  if (!timer.running || timer.endsAt == null) return timer
  const remainingMs = timer.endsAt - now
  if (remainingMs <= 0) return { ...timer, running: false, endsAt: null, remainingMs: 0 }
  return { ...timer, remainingMs }
}

export function beginRest(timer: RestTimer, now: number): RestTimer {
  const remainingMs = timer.presetSec * 1000
  return { ...timer, running: true, remainingMs, endsAt: now + remainingMs }
}

export function resumeOrStart(timer: RestTimer, now: number): RestTimer {
  const synced = syncRestTimer(timer, now)
  const remainingMs = !synced.running && synced.remainingMs > 0 ? synced.remainingMs : synced.presetSec * 1000
  return { ...synced, running: true, remainingMs, endsAt: now + remainingMs }
}

export function pauseRestTimer(timer: RestTimer, now: number): RestTimer {
  const synced = syncRestTimer(timer, now)
  return { ...synced, running: false, endsAt: null }
}

export function resetRestTimer(timer: RestTimer): RestTimer {
  return idleRestTimer(timer.presetSec)
}

export function skipRestTimer(timer: RestTimer): RestTimer {
  return { ...timer, running: false, endsAt: null, remainingMs: 0 }
}

export function chooseRestPreset(timer: RestTimer, presetSec: number): RestTimer {
  if (timer.running) return { ...timer, presetSec }
  return idleRestTimer(presetSec)
}

export function formatRest(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
