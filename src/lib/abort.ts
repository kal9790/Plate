export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

export function abortedError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError')
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return
  const reason = signal.reason
  if (isAbortError(reason)) throw reason
  throw abortedError()
}

/** User cancellation wins over the timeout so a stale search can be ignored. */
export function withTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal {
  const timeout = AbortSignal.timeout(ms)
  if (!signal) return timeout
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([signal, timeout])
  const controller = new AbortController()
  const onAbort = () => controller.abort(signal.aborted ? signal.reason : timeout.reason)
  if (signal.aborted || timeout.aborted) {
    onAbort()
    return controller.signal
  }
  signal.addEventListener('abort', onAbort, { once: true })
  timeout.addEventListener('abort', onAbort, { once: true })
  return controller.signal
}
