import { useState } from 'react'
import { COMPONENTS, GUESS_RESULTS, machineHistory, type Job } from '../domain/job'
import { formatConverted } from '../domain/units'
import type { JobStore } from '../storage/store'
import { JobList } from './JobList'
import { Photo } from './Photo'
import { Symbol } from './Symbol'

function Part({ title, text }: { title: string; text: string }) {
  return text ? <section><h3>{title}</h3><p className="text">{text}</p></section> : null
}

interface Props {
  job: Job
  jobs: Job[]
  store: JobStore
  onDelete: () => Promise<void>
}

export function JobDetail({ job, jobs, store, onDelete }: Props) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const history = machineHistory(jobs, job)
  const facts = [job.date, COMPONENTS[job.component], job.serial, job.hours && `${job.hours} h`].filter(Boolean)

  return (
    <article className="detail">
      <a className="back" href="#jobs">All jobs</a>
      <header>
        <Symbol of={job.component} />
        <div>
          <h2>{job.machine}</h2>
          <p className="meta">{facts.join(' · ')}</p>
        </div>
        <span className={`status ${job.status}`}>{job.status === 'fixed' ? 'Fixed' : 'Open'}</span>
      </header>

      <Part title="Symptoms" text={job.symptoms} />
      {job.readings.length > 0 && (
        <section>
          <h3>Readings</h3>
          <dl className="readings">
            {job.readings.map((r, i) => (
              <div key={i}>
                <dt>{r.label}</dt>
                <dd>{r.value} {r.unit}<small>{formatConverted(r.value, r.unit)}</small></dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <Part
        title={job.guessResult ? `First diagnosis: ${GUESS_RESULTS[job.guessResult].toLowerCase()}` : 'First diagnosis'}
        text={job.firstGuess}
      />
      <Part title="Cause" text={job.cause} />
      <Part title="Fix" text={job.fix} />
      <Part title="Parts used" text={job.parts} />
      <Part title="What I learned" text={job.lesson} />
      {job.photos.length > 0 && (
        <section>
          <h3>Photos</h3>
          <div className="photos">
            {job.photos.map((id, i) => <Photo key={id} id={id} store={store} alt={`Photo ${i + 1} of ${job.machine}`} />)}
          </div>
        </section>
      )}

      <div className="actions">
        <a className="button main" href={`#edit-${job.id}`}>Edit</a>
        {asking ? (
          <>
            <button className="danger" disabled={busy} onClick={async () => {
              setBusy(true)
              await onDelete()
              setBusy(false)
            }}>Delete for good</button>
            <button onClick={() => setAsking(false)}>Keep it</button>
          </>
        ) : <button onClick={() => setAsking(true)}>Delete</button>}
      </div>

      {history.length > 0 && (
        <section>
          <h3>Other jobs on this machine</h3>
          <JobList jobs={history} />
        </section>
      )}
    </article>
  )
}
