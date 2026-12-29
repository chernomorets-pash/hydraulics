import { COMPONENTS, type Job } from '../domain/job'
import { Symbol } from './Symbol'

export function JobList({ jobs, selected }: { jobs: Job[]; selected?: string }) {
  return (
    <ul className="jobs">
      {jobs.map((j) => (
        <li key={j.id}>
          <a href={`#job-${j.id}`} aria-current={j.id === selected ? 'true' : undefined}>
            <Symbol of={j.component} />
            <span className="what">
              <strong>{j.machine}</strong>
              <span className="line">{j.cause || j.symptoms}</span>
              <span className="meta">{j.date} · {COMPONENTS[j.component]}</span>
            </span>
            <span className={`status ${j.status}`}>{j.status === 'fixed' ? 'Fixed' : 'Open'}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
