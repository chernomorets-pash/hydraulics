import { useEffect, useMemo, useRef, useState } from 'react'
import { BenchScreen } from './bench/BenchScreen'
import type { ClockActions } from './components/Clock'
import { JobDetail } from './components/JobDetail'
import { JobForm } from './components/JobForm'
import { Log } from './components/Log'
import { StatsScreen } from './components/StatsScreen'
import { OpenJobs } from './components/OpenJobs'
import { MenuButton, SidePanel } from './components/Panel'
import { draftFromJob, jobFromDraft, newDraft, type Draft } from './domain/draft'
import { jobTitle, localDate, sameWorkOrder, type Job } from './domain/job'
import type { TestReport } from './domain/report'
import { completeWork, formatDuration, isRunning, pauseWork, switchTo, workedMs, workedToday } from './domain/time'
import { jobsToImport, parseBackup, parseBackupTests, toBackup, toCsv } from './domain/transfer'
import { dropDraft, loadDraft } from './storage/drafts'
import type { JobStore } from './storage/store'
import { useNow } from './useNow'
import { go, useRoute } from './useRoute'

const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort()

export function App({ store }: { store: JobStore }) {
  const route = useRoute()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [tests, setTests] = useState<TestReport[] | null>(null)
  const [testFailure, setTestFailure] = useState('')
  const [failure, setFailure] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => store.subscribe((next) => {
    setJobs(next)
    setFailure('')
  }, setFailure), [store])

  useEffect(() => store.subscribeTests((next) => {
    setTests(next)
    setTestFailure('')
  }, setTestFailure), [store])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(timer)
  }, [message])

  const all = useMemo(() => jobs ?? [], [jobs])
  // Oldest first and never re-sorted, so a block does not move under your thumb.
  const open = useMemo(() => all.filter((j) => j.status === 'open').sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [all])
  const finished = useMemo(() => all.filter((j) => j.status === 'completed'), [all])
  const running = all.find(isRunning)
  const now = useNow(running !== undefined)

  const selected = route.view === 'job' || route.view === 'edit' ? all.find((j) => j.id === route.id) : undefined
  const editing = route.view === 'new' || (route.view === 'edit' && selected !== undefined)

  /** One change at a time: a double tap must not start two clocks. */
  const working = useRef(false)
  async function change(work: () => Promise<void>) {
    if (working.current) return
    working.current = true
    try {
      await work()
    } catch {
      setMessage('That was not saved. Check your connection and try again.')
    } finally {
      working.current = false
    }
  }

  const actions: ClockActions = {
    start: (job) => change(async () => {
      for (const j of switchTo(all, job.id, new Date())) await store.save(j)
    }),
    pause: (job) => change(() => store.save(pauseWork(job, new Date()))),
    complete: (job, when, workDone) => change(async () => {
      const done = completeWork(job, when, workDone)
      await store.save(done)
      setMessage(`${jobTitle(job)} is in the log: ${formatDuration(workedMs(done, when.getTime()))}.`)
      go('jobs')
    }),
  }

  /** Photos nothing points at any more. A failure here only wastes space. */
  const dropPhotos = (before: string[], after: string[]) =>
    Promise.allSettled(before.filter((p) => !after.includes(p)).map((p) => store.removePhoto(p)))

  async function save(draft: Draft, startClock: boolean) {
    const job = jobFromDraft(draft, selected)
    const changes = startClock ? switchTo([...all.filter((j) => j.id !== job.id), job], job.id, new Date()) : [job]
    for (const j of changes) await store.save(j)
    dropDraft(draft)
    void dropPhotos(selected?.photos ?? [], job.photos)
    setMessage('Saved.')
    go(selected ? `job-${job.id}` : 'jobs')
  }

  function cancel(draft: Draft) {
    dropDraft(draft)
    void dropPhotos(draft.photos, selected?.photos ?? [])
    go(selected ? `job-${selected.id}` : 'jobs')
  }

  const remove = (job: Job) => change(async () => {
    await store.remove(job.id)
    void dropPhotos(job.photos, [])
    setMessage('Deleted.')
    go(job.status === 'completed' ? 'log' : 'jobs')
  })

  async function download(kind: 'csv' | 'json') {
    if (!store.download) return
    try {
      await store.download(`work-log-${localDate()}.${kind}`, kind === 'csv' ? toCsv(all) : toBackup(all, tests ?? []))
    } catch {
      setMessage('The file was not saved.')
    }
  }

  async function restore(file: File) {
    let done = 0
    try {
      const text = await file.text()
      for (const job of jobsToImport(all, parseBackup(text))) {
        await store.save(job)
        done++
      }
      for (const test of jobsToImport(tests ?? [], parseBackupTests(text))) {
        await store.saveTest(test)
        done++
      }
      setMessage(done ? `Added or updated ${done} ${done === 1 ? 'record' : 'records'}.` : 'Everything in that backup is already here.')
    } catch (e) {
      setMessage(done ? `Stopped after ${done} records. Try the same file again to finish.` : e instanceof Error ? e.message : 'The backup could not be read.')
    }
  }

  const formKey = editing ? (route.view === 'edit' ? route.id : 'new') : ''
  const formStart = useMemo(() => {
    if (!formKey) return null
    const restored = loadDraft(formKey)
    return {
      start: restored ?? (selected ? draftFromJob(selected) : newDraft(crypto.randomUUID())),
      restored: restored !== null,
    }
    // Read once per opened form, not on every render.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [formKey])

  const screen = `${route.view}-${selected?.id ?? ''}`
  useEffect(() => {
    scrollTo?.(0, 0)
  }, [screen])

  const tab = route.view === 'log' || selected?.status === 'completed' ? 'log' : 'jobs'

  if (route.view === 'stats' || route.view === 'newtest' || route.view === 'test' || route.view === 'edittest') {
    return <StatsScreen route={route} tests={tests} failure={testFailure} jobs={all} store={store} />
  }

  if (route.view === 'bench') {
    return (
      <div className="app">
        <SidePanel />
        <header className="top">
          <div className="wide bar"><MenuButton /><h1>Test Bench Simulator</h1></div>
        </header>
        <BenchScreen jobs={open} />
      </div>
    )
  }

  return (
    <div className={editing ? 'app editing' : 'app'}>
      <SidePanel />
      <header className="top">
        <div className="wrap bar">
          <MenuButton />
          <h1>Work orders</h1>
          {jobs && <p>Today <b>{formatDuration(workedToday(all, now))}</b></p>}
        </div>
      </header>

      <main className="wrap">
        <div role="status">{message && <p className="notice">{message}</p>}</div>
        {failure && <p className="notice error" role="alert">{failure}</p>}
        {!jobs ? !failure && <p className="empty">Opening your log…</p>
          : formStart && editing ? (
            <JobForm key={formKey} {...formStart} isNew={!selected} store={store}
              machines={unique(all.map((j) => j.machine))} clients={unique(all.map((j) => j.client))}
              duplicate={(wo) => {
                const other = sameWorkOrder(all, wo, formStart.start.id)
                return other ? `This number is already used: ${other.client || other.machine}, ${other.status}.` : ''
              }}
              onSave={save} onCancel={cancel} />
          ) : selected ? (
            <JobDetail key={selected.id} job={selected} jobs={all} tests={tests ?? []} store={store} actions={actions}
              onChange={(job) => store.save(job)} onDelete={() => remove(selected)} />
          ) : route.view === 'open' ? <OpenJobs jobs={open} actions={actions} />
          : route.view === 'log' ? (
            <>
              <Log jobs={finished} />
              <footer>
                <p>{store.place}</p>
                <div className="actions">
                  {store.download && all.length > 0 && <>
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
            </>
          ) : <div className="empty"><p>That job is not here.</p><a className="button" href="#jobs">Show open jobs</a></div>}
      </main>

      {!editing && (
        <nav aria-label="Main">
          <a href="#jobs" aria-current={tab === 'jobs' ? 'page' : undefined}>Open jobs{open.length > 0 && ` (${open.length})`}</a>
          <a className="add" href="#new">New WO</a>
          <a href="#log" aria-current={tab === 'log' ? 'page' : undefined}>Log</a>
        </nav>
      )}
    </div>
  )
}
