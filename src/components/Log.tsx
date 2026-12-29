import { useMemo, useState } from 'react'
import { COMPONENTS, guessRecord, type Component, type Job } from '../domain/job'
import { filterJobs, type Filters } from '../domain/search'
import { formatDuration, workedMs } from '../domain/time'
import { useNow } from '../useNow'
import { LogList } from './LogList'
import { Symbol } from './Symbol'

const NO_FILTERS: Filters = { text: '', component: '' }

export function Log({ jobs }: { jobs: Job[] }) {
  const [filters, setFilters] = useState(NO_FILTERS)
  const shown = useMemo(() => filterJobs(jobs, filters), [jobs, filters])
  // Only components that occur: no row of zeros to scroll past.
  const used = (Object.keys(COMPONENTS) as Component[]).filter((c) => jobs.some((j) => j.component === c))
  const now = useNow(false)
  const total = shown.reduce((sum, j) => sum + workedMs(j, now), 0)
  const record = guessRecord(jobs)

  if (!jobs.length) {
    return <div className="empty"><h2>Nothing in the log yet</h2><p>When you press Completed on a job, it moves here with its time.</p></div>
  }
  return (
    <>
      <input id="search" type="search" aria-label="Search the log" placeholder="Client, WO number, date, work…"
        value={filters.text} onChange={(e) => setFilters({ ...filters, text: e.target.value })} />
      {used.length > 0 && (
        <div className="strip" role="group" aria-label="Filter by component">
          {used.map((c) => (
            <button key={c} aria-pressed={filters.component === c}
              onClick={() => setFilters({ ...filters, component: filters.component === c ? '' : c })}>
              <Symbol of={c} />{COMPONENTS[c]}
            </button>
          ))}
        </div>
      )}
      {shown.length ? (
        <>
          <p className="meta sum">{shown.length} {shown.length === 1 ? 'job' : 'jobs'}, {formatDuration(total)}
            {record.scored > 0 && `. First diagnosis right ${record.right} of ${record.scored}`}</p>
          <LogList jobs={shown} />
        </>
      ) : <div className="empty"><p>No jobs match.</p><button onClick={() => setFilters(NO_FILTERS)}>Clear search</button></div>}
    </>
  )
}
