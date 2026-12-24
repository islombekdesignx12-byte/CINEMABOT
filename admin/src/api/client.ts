import { getInitData } from '../lib/telegram'

export class ApiError extends Error {
  status: number
  code: string
  extra: Record<string, unknown>
  retryAfter: number | null
  constructor(status: number, code: string, message: string, extra: Record<string, unknown> = {}, retryAfter: number | null = null) {
    super(message)
    this.status = status
    this.code = code
    this.extra = extra
    this.retryAfter = retryAfter
  }
}

type AuthListener = (e: ApiError) => void
const authListeners = new Set<AuthListener>()

/** Subscribe to fatal auth failures (401 anywhere, 403 on /me). Returns an unsubscribe fn. */
export function onAuthError(fn: AuthListener): () => void {
  authListeners.add(fn)
  return () => authListeners.delete(fn)
}

export interface RequestOpts {
  query?: Record<string, string | number | boolean | null | undefined>
  json?: unknown
  form?: FormData
  signal?: AbortSignal
}

export async function request<T>(method: string, path: string, opts: RequestOpts = {}): Promise<T> {
  let url = `/api${path}`
  if (opts.query) {
    const sp = new URLSearchParams()
    for (const [k, v] of Object.entries(opts.query)) if (v !== undefined && v !== null && v !== '') sp.set(k, String(v))
    const qs = sp.toString()
    if (qs) url += `?${qs}`
  }
  const headers: Record<string, string> = { Authorization: `tma ${getInitData()}`, Accept: 'application/json' }
  let body: BodyInit | undefined
  if (opts.form) body = opts.form
  else if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.json)
  }

  let res: Response
  try {
    res = await fetch(url, { method, headers, body, signal: opts.signal, cache: 'no-store' })
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e
    throw new ApiError(0, 'network', 'Network error')
  }

  let data: unknown = null
  const text = await res.text().catch(() => '')
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error ?? {}
    const { code, message, ...extra } = err as Record<string, unknown>
    const ra = Number(res.headers.get('Retry-After'))
    const e = new ApiError(
      res.status,
      String(code ?? (res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'server_error' : 'error')),
      String(message ?? res.statusText ?? 'Error'),
      extra,
      Number.isFinite(ra) && ra > 0 ? ra : null,
    )
    if (res.status === 401 || (res.status === 403 && path === '/me')) authListeners.forEach((l) => l(e))
    throw e
  }
  return data as T
}

export const get = <T>(path: string, query?: RequestOpts['query'], signal?: AbortSignal) => request<T>('GET', path, { query, signal })
export const post = <T>(path: string, json?: unknown, signal?: AbortSignal) => request<T>('POST', path, { json, signal })
