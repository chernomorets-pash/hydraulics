import { KINDS, type Job } from '../domain/job'
import { isRunning } from '../domain/time'
import { Clock, type ClockActions } from './Clock'

export function OpenJobs({ jobs, actions }: { jobs: Job[]; actions: ClockActions }) {
  if (!jobs.length) {
    return (
      <div className="empty">
        <h2>No open jobs</h2>
        <p>Take a work order from the bin and add its number, client and problem. Then start the clock.</p>
        <a className="button main" href="#new">Add a work order</a>
      </div>
    )
  }
  return (
    <ul className="blocks">
      {jobs.map((j) => (
        <li key={j.id} className={isRunning(j) ? 'block running' : 'block'}>
          <a className="open" href={`#job-${j.id}`}>
            <span className="wo">{j.woNumber ? `WO ${j.woNumber}` : 'No WO number'}</span>
            <span className="client">{j.client || 'No client'}</span>
            <span className="meta">{[j.machine, j.kind === 'inspection' && KINDS.inspection].filter(Boolean).join(' · ')}</span>
            {j.symptoms && <span className="problem">{j.symptoms}</span>}
          </a>
          <Clock job={j} actions={actions} />
        </li>
      ))}
    </ul>
  )
}
