import { useSyncExternalStore } from 'react'

export type Route = { view: 'open' } | { view: 'log' } | { view: 'new' } | { view: 'bench' } | { view: 'stats' } | { view: 'newtest' } | { view: 'test' | 'edittest'; id: string } | { view: 'job' | 'edit'; id: string }

function subscribe(changed: () => void) {
  addEventListener('hashchange', changed)
  return () => removeEventListener('hashchange', changed)
}

/** The address decides what is on screen, so the phone's Back button works. */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  if (hash === '#new') return { view: 'new' }
  if (hash === '#log') return { view: 'log' }
  if (hash === '#bench') return { view: 'bench' }
  if (hash === '#stats') return { view: 'stats' }
  if (hash === '#newtest') return { view: 'newtest' }
  const m = /^#(job|edit|test|edittest)-([A-Za-z0-9-]+)$/.exec(hash)
  return m ? { view: m[1] as 'job' | 'edit' | 'test' | 'edittest', id: m[2] } : { view: 'open' }
}

export function go(hash: 'jobs' | 'log' | 'new' | 'bench' | 'stats' | 'newtest' | `test-${string}` | `edittest-${string}` | `job-${string}` | `edit-${string}`): void {
  location.hash = hash
}
