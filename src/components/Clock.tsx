import { useState } from 'react'
import type { Job } from '../domain/job'
import { formatClock, isForgotten, isRunning, workedMs } from '../domain/time'
import { useNow } from '../useNow'

export interface ClockActions {
  start(job: Job): Promise<void>
  pause(job: Job): Promise<void>
  complete(job: Job, when: Date, workDone: string): Promise<void>
}

/** Clear of the bottom bar, which would otherwise cover it on a phone. */
const reveal = (form: HTMLFormElement | null) => form?.scrollIntoView?.({ block: 'nearest' })

/** The time on a job, with the three things you can do to it. */
export function Clock({ job, actions }: { job: Job; actions: ClockActions }) {
  const running = isRunning(job)
  const now = useNow(running)
  const [finishing, setFinishing] = useState<{ when: Date; text: string } | null>(null)
  const worked = workedMs(job, now)
  const name = job.woNumber || job.client

  return (
    <div className="clock">
      <p className="time">
        <span className="digits">{formatClock(worked)}</span>
        <span>{running ? 'Running' : worked ? 'Paused' : 'Not started'}</span>
      </p>
      {isForgotten(job, now) && (
        <p className="error">Running for over 12 hours. Pause it, then <a href={`#job-${job.id}`}>correct the time</a>.</p>
      )}
      {finishing ? (
        <form ref={reveal} onSubmit={(e) => {
          e.preventDefault()
          void actions.complete(job, finishing.when, finishing.text)
        }}>
          <label htmlFor={`done-${job.id}`}>What did you do?</label>
          <textarea id={`done-${job.id}`} rows={3} autoFocus value={finishing.text}
            onChange={(e) => setFinishing({ ...finishing, text: e.target.value })} />
          <div className="two">
            <button type="button" onClick={() => setFinishing(null)}>Not yet</button>
            <button className="ink">Complete job</button>
          </div>
        </form>
      ) : (
        <div className="two">
          {running
            ? <button className="big main" aria-label={`Pause ${name}`} onClick={() => actions.pause(job)}>Pause</button>
            : <button className="big main" aria-label={`Start ${name}`} onClick={() => actions.start(job)}>{worked ? 'Resume' : 'Start'}</button>}
          {/* The work ended when this was pressed, not when the note was typed. */}
          <button className="big" aria-label={`Completed ${name}`} onClick={() => setFinishing({ when: new Date(), text: job.fix })}>Completed</button>
        </div>
      )}
    </div>
  )
}
