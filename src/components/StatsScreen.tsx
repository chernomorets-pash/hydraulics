import { useEffect, useState } from 'react'
import type { Job } from '../domain/job'
import type { TestFilters, TestReport } from '../domain/report'
import type { JobStore } from '../storage/store'
import { go, type Route } from '../useRoute'
import { MenuButton, SidePanel } from './Panel'
import { TestDetail } from './TestDetail'
import { TestForm } from './TestForm'
import { TestList } from './TestList'

interface Props {
  route: Extract<Route, { view: 'stats' | 'newtest' | 'test' | 'edittest' }>
  tests: TestReport[] | null
  failure: string
  jobs: Job[]
  store: JobStore
}

/** Test sheets from the bench: the list, one sheet, and the form. */
export function StatsScreen({ route, tests, failure, jobs, store }: Props) {
  // Lives here, so opening a sheet and coming back keeps the search.
  const [filters, setFilters] = useState<TestFilters>({ text: '', pick: '', control: '' })
  const [message, setMessage] = useState('')
  const id = 'id' in route ? route.id : ''
  const test = tests?.find((t) => t.id === id)
  const form = route.view === 'newtest' || (route.view === 'edittest' && test !== undefined)

  useEffect(() => {
    scrollTo?.(0, 0)
  }, [route.view, id])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(timer)
  }, [message])

  const dropPhotos = (before: string[], after: string[]) =>
    void Promise.allSettled(before.filter((p) => !after.includes(p)).map((p) => store.removePhoto(p)))

  return (
    <div className={form ? 'app editing stats' : 'app stats'}>
      <SidePanel />
      <header className="top">
        <div className="wrap bar">
          <MenuButton />
          <h1>Statistics</h1>
          {!form && <a className="button ink" href="#newtest">Add test</a>}
        </div>
      </header>
      <main className="wrap">
        <div role="status">{message && <p className="notice">{message}</p>}</div>
        {failure && <p className="notice error" role="alert">{failure}</p>}
        {!tests ? !failure && <p className="empty">Opening your tests…</p>
          : form ? (
            <TestForm key={id || 'new'} test={test} tests={tests} jobs={jobs} store={store} dropPhotos={dropPhotos}
              onSaved={(saved) => {
                setMessage('Saved.')
                go(`test-${saved.id}`)
              }}
              onCancel={() => go(test ? `test-${test.id}` : 'stats')} />
          ) : route.view === 'stats' ? <TestList tests={tests} filters={filters} onFilter={setFilters} store={store} />
          : test ? (
            <TestDetail key={test.id} test={test} tests={tests} jobs={jobs} store={store}
              onCompare={() => {
                setFilters({ text: '', pick: `unit:${test.unit}`, control: '' })
                go('stats')
              }}
              onDelete={async () => {
                await store.removeTest(test.id)
                dropPhotos(test.photos, [])
                setMessage('Deleted.')
                go('stats')
              }} />
          ) : <div className="empty"><p>That test is not here.</p><a className="button" href="#stats">Show all tests</a></div>}
      </main>
    </div>
  )
}
