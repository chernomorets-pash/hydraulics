import type { Job } from './job'

/** One stretch of work. `end` is null while the clock is running. ISO timestamps. */
export interface Session {
  start: string
  end: string | null
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** Longer than any normal shift: the clock was probably left on. */
export const FORGOTTEN_AFTER = 12 * HOUR

const at = (iso: string) => Date.parse(iso)

/** Time is worked out from timestamps, so it stays right with the phone locked or the page closed. */
const length = (s: Session, now: number) => Math.max(0, (s.end ? at(s.end) : now) - at(s.start))

export const runningSession = (job: Job) => job.sessions.find((s) => s.end === null)
export const isRunning = (job: Job) => runningSession(job) !== undefined
export const workedMs = (job: Job, now: number) => job.sessions.reduce((sum, s) => sum + length(s, now), 0)

export function isForgotten(job: Job, now: number): boolean {
  const s = runningSession(job)
  return s !== undefined && length(s, now) > FORGOTTEN_AFTER
}

const touch = (job: Job, when: Date, change: Partial<Job>): Job => ({ ...job, ...change, updatedAt: when.toISOString() })

export function startWork(job: Job, when: Date): Job {
  if (isRunning(job) || job.status === 'completed') return job
  return touch(job, when, { sessions: [...job.sessions, { start: when.toISOString(), end: null }] })
}

export function pauseWork(job: Job, when: Date): Job {
  if (!isRunning(job)) return job
  return touch(job, when, {
    sessions: job.sessions.map((s) => {
      if (s.end) return s
      // A device with a slow clock must not end the work before it began.
      return { ...s, end: new Date(Math.max(when.getTime(), at(s.start))).toISOString() }
    }),
  })
}

/**
 * Everything to save when a clock is started: one person works on one job at a
 * time, so any other running clock is paused at the same moment.
 */
export function switchTo(jobs: Job[], id: string, when: Date): Job[] {
  const target = jobs.find((j) => j.id === id)
  if (!target || isRunning(target) || target.status === 'completed') return []
  return [...jobs.filter((j) => j.id !== id && isRunning(j)).map((j) => pauseWork(j, when)), startWork(target, when)]
}

export function completeWork(job: Job, when: Date, workDone: string): Job {
  return touch(pauseWork(job, when), when, {
    status: 'completed', completedAt: when.toISOString(), fix: workDone.trim(),
  })
}

export const reopen = (job: Job, when: Date) => touch(job, when, { status: 'open', completedAt: '' })

/** Work done by all jobs on the local calendar day that contains `now`. */
export function workedToday(jobs: Job[], now: number): number {
  const day = new Date(now)
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()
  let sum = 0
  for (const s of jobs.flatMap((j) => j.sessions))
    sum += Math.max(0, (s.end ? at(s.end) : now) - Math.max(at(s.start), from))
  return sum
}

/** Replaces the sessions after a correction by hand; throws a readable Error when they make no sense. */
export function setSessions(job: Job, sessions: Session[], when: Date): Job {
  const sorted = [...sessions].sort((a, b) => at(a.start) - at(b.start))
  sorted.forEach((s, i) => {
    const end = s.end ? at(s.end) : when.getTime()
    if (Number.isNaN(at(s.start)) || Number.isNaN(end)) throw new Error('Fill in both the start and the end.')
    if (at(s.start) > when.getTime() || end > when.getTime()) throw new Error('That time is in the future.')
    if (end <= at(s.start)) throw new Error('The end must be after the start.')
    const next = sorted[i + 1]
    if (next && end > at(next.start)) throw new Error('That overlaps other time on this job.')
  })
  return touch(job, when, { sessions: sorted })
}

const two = (n: number) => String(n).padStart(2, '0')

/** Ticking clock: 1:05:09 */
export function formatClock(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}

/** For reading: 2 h 15 min */
export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / MINUTE)
  const h = Math.floor(minutes / 60)
  return h ? `${h} h ${minutes % 60} min` : `${minutes} min`
}

/** For invoices and spreadsheets: 2.25 */
export const decimalHours = (ms: number) => (ms / HOUR).toFixed(2)

/** Local value for a datetime-local field. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
}
