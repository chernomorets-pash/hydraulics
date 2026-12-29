import { useEffect, useMemo, useState } from 'react'
import { JobDetail } from './components/JobDetail'
import { JobForm } from './components/JobForm'
import { JobList } from './components/JobList'
import { Symbol } from './components/Symbol'
import { draftFromJob, jobFromDraft, newDraft, type Draft } from './domain/draft'
import { COMPONENTS, guessRecord, localDate, type Component, type Job } from './domain/job'
import { filterJobs, type Filters } from './domain/search'
import { jobsToImport, parseBackup, toBackup, toCsv } from './domain/transfer'
import { dropDraft, loadDraft } from './storage/drafts'
import type { JobStore } from './storage/store'
import { go, useRoute } from './useRoute'

const NO_FILTERS: Filters = { text: '', component: '', status: '' }

export function App({ store }: { store: JobStore }) {
  const route = useRoute()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [failure, setFailure] = useState('')
  const [message, setMessage] = useState('')
  const [filters, setFilters] = useState(NO_FILTERS)

  useEffect(() => store.subscribe((next) => {
    setJobs(next)
    setFailure('')
  }, setFailure), [store])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(timer)
  }, [message])

  const shown = useMemo(() => filterJobs(jobs ?? [], filters), [jobs, filters])
  const machines = useMemo(() => [...new Set((jobs ?? []).map((j) => j.machine))].sort(), [jobs])
  const counts = useMemo(() => {
    const c: Partial<Record<Component, number>> = {}
    for (const j of jobs ?? []) c[j.component] = (c[j.component] ?? 0) + 1
    return c
  }, [jobs])
  const record = guessRecord(jobs ?? [])
  const open = (jobs ?? []).filter((j) => j.status === 'open').length

  const selected = route.view === 'job' || route.view === 'edit' ? jobs?.find((j) => j.id === route.id) : undefined
  const editing = route.view === 'new' || (route.view === 'edit' && selected !== undefined)

  /** Photos nothing points at any more. A failure here only wastes space. */
  const dropPhotos = (before: string[], after: string[]) =>
    Promise.allSettled(before.filter((p) => !after.includes(p)).map((p) => store.removePhoto(p)))

  async function save(draft: Draft) {
    const job = jobFromDraft(draft)
    await store.save(job)
    dropDraft(draft)
    void dropPhotos(selected?.photos ?? [], job.photos)
    setMessage('Saved.')
    go(`job-${job.id}`)
  }

  function cancel(draft: Draft) {
    dropDraft(draft)
    void dropPhotos(draft.photos, selected?.photos ?? [])
    go(selected ? `job-${selected.id}` : 'jobs')
  }

  async function remove(job: Job) {
    try {
      await store.remove(job.id)
      void dropPhotos(job.photos, [])
      setMessage('Deleted.')
      go('jobs')
    } catch {
      setMessage('That job was not deleted. Check your connection and try again.')
    }
  }

  async function download(kind: 'csv' | 'json') {
    if (!store.download || !jobs) return
    const name = `fault-log-${localDate()}.${kind}`
    try {
      await store.download(name, kind === 'csv' ? toCsv(jobs) : toBackup(jobs))
    } catch {
      setMessage('The file was not saved.')
    }
  }

  async function restore(file: File) {
    let done = 0
    try {
      const incoming = jobsToImport(jobs ?? [], parseBackup(await file.text()))
      for (const job of incoming) {
        await store.save(job)
        done++
      }
      setMessage(done ? `Added or updated ${done} ${done === 1 ? 'job' : 'jobs'}.` : 'Everything in that backup is already here.')
    } catch (e) {
      setMessage(done ? `Stopped after ${done} jobs. Try the same file again to finish.` : e instanceof Error ? e.message : 'The backup could not be read.')
    }
  }

  function form() {
    const restored = loadDraft(route.view === 'edit' ? route.id : 'new')
    const start = restored ?? (selected ? draftFromJob(selected) : newDraft(crypto.randomUUID()))
    return { start, restored: restored !== null }
  }
  const formKey = editing ? (route.view === 'edit' ? route.id : 'new') : ''
  // Read once per opened form, not on every render.
  // oxlint-disable-next-line react/exhaustive-deps
  const formStart = useMemo(() => (formKey ? form() : null), [formKey])

  useEffect(() => {
    scrollTo?.(0, 0)
  }, [formKey, selected?.id])

  return (
    <div className={`app ${editing || selected ? 'has-detail' : ''}`}>
      <header className="top">
        <div className="wrap bar">
          <div>
            <h1><a href="#jobs">Hydraulic fault log</a></h1>
            {jobs && jobs.length > 0 && (
              <p>{jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}, {open} open
                {record.scored > 0 && `. First diagnosis right ${record.right} of ${record.scored}`}</p>
            )}
          </div>
          {!editing && <a className="button dark" href="#new">New fault</a>}
        </div>
        <div className="wrap strip" role="group" aria-label="Filter by component">
          {(Object.keys(COMPONENTS) as Component[]).map((c) => (
            <button key={c} aria-pressed={filters.component === c} onClick={() => {
              setFilters({ ...filters, component: filters.component === c ? '' : c })
              if (!editing) go('jobs')
            }}>
              <Symbol of={c} /><span>{COMPONENTS[c]}</span><b>{counts[c] ?? 0}</b>
            </button>
          ))}
        </div>
      </header>

      <main className="wrap">
        <div role="status">{message && <p className="notice">{message} <button onClick={() => setMessage('')}>Close</button></p>}</div>
        {failure && <p className="notice bad" role="alert">{failure}</p>}
        {!jobs && !failure && <p className="empty">Opening your log…</p>}

        {jobs && (
          <div className="columns">
            <div className="side">
              {jobs.length === 0 ? (
                <div className="empty">
                  <h2>No faults logged yet</h2>
                  <p>Start with the last one you fixed. Two minutes is enough: the machine, what it did, what you measured and what it turned out to be.</p>
                  {!editing && <a className="button main" href="#new">Log your first fault</a>}
                </div>
              ) : (
                <>
                  <div className="find">
                    <input id="search" type="search" aria-label="Search jobs" placeholder="Search machine, symptom, part…"
                      value={filters.text} onChange={(e) => setFilters({ ...filters, text: e.target.value })} />
                    <select id="show" aria-label="Show" value={filters.status}
                      onChange={(e) => setFilters({ ...filters, status: e.target.value as Filters['status'] })}>
                      <option value="">All jobs</option>
                      <option value="open">Open</option>
                      <option value="fixed">Fixed</option>
                    </select>
                  </div>
                  {shown.length ? <JobList jobs={shown} selected={selected?.id} /> : (
                    <p className="empty">No jobs match. <button onClick={() => setFilters(NO_FILTERS)}>Clear search and filters</button></p>
                  )}
                </>
              )}
              <footer>
                <p>{store.place}</p>
                <div className="adds">
                  {store.download && jobs.length > 0 && <>
                    <button onClick={() => download('csv')}>Spreadsheet (CSV)</button>
                    <button onClick={() => download('json')}>Backup, without photos</button>
                  </>}
                  <label className="button file">Restore backup
                    <input id="restore" type="file" accept=".json,application/json" onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) void restore(file)
                    }} />
                  </label>
                </div>
              </footer>
            </div>

            <div className="pane">
              {formStart && editing ? (
                <JobForm key={formKey} {...formStart} isNew={!selected} machines={machines} store={store} onSave={save} onCancel={cancel} />
              ) : selected ? (
                <JobDetail key={selected.id} job={selected} jobs={jobs} store={store} onDelete={() => remove(selected)} />
              ) : route.view !== 'list' ? <p className="empty">That job is not in the log. <a href="#jobs">Show all jobs</a></p>
                : jobs.length > 0 && <p className="empty hint-pane">Pick a job to see the readings, cause and fix.</p>}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
