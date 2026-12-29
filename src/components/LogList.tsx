import { jobTitle, logDate, type Job } from '../domain/job'
import { formatDuration, isRunning, workedMs } from '../domain/time'
import { useNow } from '../useNow'

/** Finished (or older) jobs, one row each. */
export function LogList({ jobs }: { jobs: Job[] }) {
  const now = useNow(jobs.some(isRunning))
  return (
    <ul className="log">
      {jobs.map((j) => (
        <li key={j.id}>
          <a href={`#job-${j.id}`}>
            <span className="row"><strong>{jobTitle(j)}</strong><b>{formatDuration(workedMs(j, now))}</b></span>
            <span className="row"><span className="client">{j.client || j.machine}</span><span className="meta">{logDate(j)}</span></span>
            <span className="line">{j.fix || j.cause || j.symptoms}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
