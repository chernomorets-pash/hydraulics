import { useState } from 'react'
import { COMPONENTS, GUESS_RESULTS, jobTitle, KINDS, logDate, machineHistory, type Job } from '../domain/job'
import { newestTest, sameOrder, showDate, type TestReport } from '../domain/report'
import { decimalHours, formatDuration, reopen, workedMs } from '../domain/time'
import { formatConverted } from '../domain/units'
import type { JobStore } from '../storage/store'
import { useNow } from '../useNow'
import { Clock, type ClockActions } from './Clock'
import { LogList } from './LogList'
import { Photo } from './Photo'
import { Symbol } from './Symbol'
import { TimeSheet } from './TimeSheet'

function Part({ title, text }: { title: string; text: string }) {
  return text ? <section><h3>{title}</h3><p className="text">{text}</p></section> : null
}

interface Props {
  job: Job
  jobs: Job[]
  tests: TestReport[]
  store: JobStore
  actions: ClockActions
  onChange: (job: Job) => Promise<void>
  onDelete: () => Promise<void>
}

export function JobDetail({ job, jobs, tests, store, actions, onChange, onDelete }: Props) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const history = machineHistory(jobs, job)
  const sheets = tests.filter((t) => sameOrder(t.woNumber, job.woNumber)).sort(newestTest)
  const done = job.status === 'completed'
  const worked = workedMs(job, useNow(false))
  const facts = [KINDS[job.kind], job.date && `received ${job.date}`, job.serial, job.hours && `${job.hours} h`].filter(Boolean)

  return (
    <article className="detail">
      <a className="back" href={done ? '#log' : '#jobs'}>{done ? 'Log' : 'Open jobs'}</a>
      <header>
        <div>
          <h2>{jobTitle(job)}</h2>
          <p className="client">{[job.client, job.woNumber && job.machine].filter(Boolean).join(' · ')}</p>
          <p className="meta">{facts.join(' · ')}</p>
        </div>
        {job.component && <figure className="kind"><Symbol of={job.component} /><figcaption>{COMPONENTS[job.component]}</figcaption></figure>}
      </header>

      {done
        ? <p className="total"><b>{formatDuration(worked)}</b> <span>{decimalHours(worked)} hours, completed {logDate(job)}</span></p>
        : <Clock job={job} actions={actions} />}

      <Part title="Customer description" text={job.symptoms} />
      <Part title="Work done" text={job.fix} />
      <Part title="Parts" text={job.parts} />
      <TimeSheet job={job} onChange={onChange} />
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
      <Part title="What I learned" text={job.lesson} />
      {job.photos.length > 0 && (
        <section>
          <h3>Photos</h3>
          <div className="photos">
            {job.photos.map((id, i) => <Photo key={id} id={id} store={store} alt={`Photo ${i + 1} of ${jobTitle(job)}`} />)}
          </div>
        </section>
      )}

      {sheets.length > 0 && (
        <section>
          <h3>Bench tests</h3>
          <ul className="links">{sheets.map((t) => <li key={t.id}><a href={`#test-${t.id}`}>{t.unit}, {showDate(t.date)}</a></li>)}</ul>
        </section>
      )}

      <div className="actions">
        <a className="button main" href={`#edit-${job.id}`}>Edit</a>
        {done && <button onClick={() => onChange(reopen(job, new Date())).catch(() => {})}>Reopen</button>}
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
          <h3>Other jobs on this unit</h3>
          <LogList jobs={history} />
        </section>
      )}
    </article>
  )
}
