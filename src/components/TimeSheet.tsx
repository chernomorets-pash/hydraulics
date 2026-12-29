import { useState } from 'react'
import type { Job } from '../domain/job'
import { formatDuration, setSessions, toLocalInput, type Session } from '../domain/time'

interface Props {
  job: Job
  onChange: (job: Job) => Promise<void>
}

const show = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Every stretch of work, correctable for the day someone forgets to press Pause. */
export function TimeSheet({ job, onChange }: Props) {
  const [editing, setEditing] = useState<{ index: number; start: string; end: string } | null>(null)
  const [error, setError] = useState('')

  /** Keeps the seconds when a field was not touched. */
  const toIso = (local: string, before?: string | null) => {
    if (before && toLocalInput(before) === local) return before
    const d = new Date(local)
    return Number.isNaN(d.getTime()) ? '' : d.toISOString()
  }

  async function save(sessions: Session[]) {
    try {
      await onChange(setSessions(job, sessions, new Date()))
      setEditing(null)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The time was not saved.')
    }
  }

  function edit(index: number) {
    const s = job.sessions[index]
    const now = new Date().toISOString()
    setError('')
    setEditing({ index, start: toLocalInput(s?.start ?? now), end: s?.end === null ? '' : toLocalInput(s?.end ?? now) })
  }

  const form = () => {
    if (!editing) return null
    const old = job.sessions[editing.index]
    const running = old?.end === null
    return (
      <form className="correct" noValidate onSubmit={(e) => {
        e.preventDefault()
        const next = [...job.sessions]
        next[editing.index] = { start: toIso(editing.start, old?.start), end: running ? null : toIso(editing.end, old?.end) || 'missing' }
        void save(next)
      }}>
        <div className="field">
          <label htmlFor="start">Start</label>
          <input id="start" type="datetime-local" value={editing.start} onChange={(e) => setEditing({ ...editing, start: e.target.value })} />
        </div>
        {!running && (
          <div className="field">
            <label htmlFor="end">End</label>
            <input id="end" type="datetime-local" value={editing.end} onChange={(e) => setEditing({ ...editing, end: e.target.value })} />
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button className="main">Save time</button>
          <button type="button" onClick={() => setEditing(null)}>Cancel</button>
          {old && <button type="button" onClick={() => save(job.sessions.filter((_, i) => i !== editing.index))}>Remove</button>}
        </div>
      </form>
    )
  }

  return (
    <section>
      <h3>Time worked</h3>
      <ul className="sheet">
        {job.sessions.map((s, i) => (
          <li key={s.start}>
            {editing?.index === i ? form() : (
              <>
                <span>{show(s.start)} to {s.end ? show(s.end) : 'now'}</span>
                {s.end && <b>{formatDuration(Date.parse(s.end) - Date.parse(s.start))}</b>}
                <button aria-label={`Correct time from ${show(s.start)}`} onClick={() => edit(i)}>Correct</button>
              </>
            )}
          </li>
        ))}
        {editing?.index === job.sessions.length && <li>{form()}</li>}
      </ul>
      {!editing && <button onClick={() => edit(job.sessions.length)}>Add time by hand</button>}
    </section>
  )
}
