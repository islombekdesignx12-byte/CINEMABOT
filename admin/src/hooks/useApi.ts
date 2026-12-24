import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'

export interface ApiState<T> {
  data: T | null
  error: ApiError | null
  /** true only for the very first load (no data yet) */
  loading: boolean
  /** true while any request is in flight (incl. refetch with stale data on screen) */
  fetching: boolean
  reload: () => void
  setData: (updater: (prev: T | null) => T | null) => void
}

/**
 * Stale-while-revalidate fetch. Keeps previous data on screen while the new request runs,
 * aborts on unmount / deps change, optional polling.
 */
export function useApi<T>(fn: ((signal: AbortSignal) => Promise<T>) | null, deps: unknown[], opts: { poll?: number } = {}): ApiState<T> {
  const [data, setDataState] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [fetching, setFetching] = useState(!!fn)
  const [tick, setTick] = useState(0)
  const fnRef = useRef(fn)
  fnRef.current = fn

  useEffect(() => {
    const f = fnRef.current
    if (!f) {
      setFetching(false)
      return
    }
    const ac = new AbortController()
    let alive = true
    setFetching(true)
    f(ac.signal)
      .then((d) => {
        if (!alive) return
        setDataState(d)
        setError(null)
      })
      .catch((e: unknown) => {
        if (!alive || (e as Error)?.name === 'AbortError') return
        setError(e instanceof ApiError ? e : new ApiError(0, 'network', String(e)))
      })
      .finally(() => {
        if (alive) setFetching(false)
      })
    return () => {
      alive = false
      ac.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  useEffect(() => {
    if (!opts.poll) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setTick((n) => n + 1)
    }, opts.poll)
    return () => window.clearInterval(id)
  }, [opts.poll])

  const reload = useCallback(() => setTick((n) => n + 1), [])
  const setData = useCallback((u: (p: T | null) => T | null) => setDataState((p) => u(p)), [])
  return { data, error, loading: data === null && fetching && !error, fetching, reload, setData }
}
