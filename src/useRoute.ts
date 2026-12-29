import { useSyncExternalStore } from 'react'

export type Route = { view: 'open' } | { view: 'log' } | { view: 'new' } | { view: 'job' | 'edit'; id: string }

function subscribe(changed: () => void) {
  addEventListener('hashchange', changed)
  return () => removeEventListener('hashchange', changed)
}

/** The address decides what is on screen, so the phone's Back button works. */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  if (hash === '#new') return { view: 'new' }
  if (hash === '#log') return { view: 'log' }
  const m = /^#(job|edit)-([A-Za-z0-9-]+)$/.exec(hash)
  return m ? { view: m[1] as 'job' | 'edit', id: m[2] } : { view: 'open' }
}

export function go(hash: 'jobs' | 'log' | 'new' | `job-${string}` | `edit-${string}`): void {
  location.hash = hash
}
