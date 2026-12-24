import { useSyncExternalStore } from 'react'

export type Route = 'dashboard' | 'users' | 'broadcast' | 'requests' | 'channels' | 'trends' | 'settings'
export const ALL_ROUTES: Route[] = ['dashboard', 'users', 'broadcast', 'requests', 'channels', 'trends', 'settings']

// Tiny hash router: "#/users". Hash routing needs no server-side fallback under /admin/.
function read(): string {
  return window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? ''
}

function subscribe(cb: () => void): () => void {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): string {
  return useSyncExternalStore(subscribe, read, () => '')
}

export function navigate(route: Route, replace = false): void {
  const h = `#/${route}`
  if (replace) window.history.replaceState(null, '', h)
  else window.location.hash = h
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export const isRoute = (s: string): s is Route => (ALL_ROUTES as string[]).includes(s)
