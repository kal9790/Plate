/** Reload only when a previous worker was replaced, and only once per page. */
export function shouldReloadForUpdate(hadController: boolean, alreadyReloaded: boolean): boolean {
  return hadController && !alreadyReloaded
}

type PlateRegistration = {
  update: () => Promise<void>
  waiting: { postMessage: (message: { type: 'SKIP_WAITING' }) => void } | null
}

const listeners = new Set<(ready: boolean) => void>()

export function subscribeToAppUpdate(listener: (ready: boolean) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify(ready: boolean) {
  for (const listener of listeners) listener(ready)
}

export async function applyAppUpdate(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration()
  registration?.waiting?.postMessage({ type: 'SKIP_WAITING' })
  window.location.reload()
}

export async function checkForAppUpdate(): Promise<'updated' | 'current' | 'unavailable'> {
  if (!('serviceWorker' in navigator)) return 'unavailable'
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) return 'unavailable'
  await registration.update()
  if (registration.waiting) {
    notify(true)
    return 'updated'
  }
  return 'current'
}

export function watchForAppUpdates(): void {
  if (!('serviceWorker' in navigator)) return
  let hadController = Boolean(navigator.serviceWorker.controller)
  let reloaded = false

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!shouldReloadForUpdate(hadController, reloaded)) {
      hadController = true
      return
    }
    reloaded = true
    window.location.reload()
  })

  const watch = (registration: ServiceWorkerRegistration) => {
    if (registration.waiting && navigator.serviceWorker.controller) notify(true)
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing
      if (!installing) return
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) notify(true)
      })
    })
  }

  const check = () => {
    void navigator.serviceWorker.getRegistration().then((registration) => {
      if (!registration) return
      watch(registration)
      void registration.update().catch(() => {
        // Offline is fine. The installed copy keeps working.
      })
    })
  }

  void navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      watch(registration)
      void registration.update()
    })
    .catch(() => {
      // Logging stays on this phone even if the worker does not install.
    })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
  })
  window.addEventListener('focus', check)
  window.addEventListener('pageshow', check)
}

export type { PlateRegistration }
