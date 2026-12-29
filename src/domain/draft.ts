import { localDate, type Job, type Reading } from './job'
import { parseNumber } from './units'

export type DraftReading = Omit<Reading, 'value'> & { key: string; value: string }

/** Changed by the clock, never by the form, so an open form cannot undo a pause. */
type Tracked = 'status' | 'completedAt' | 'sessions'

/** A job as it is being typed: numbers are still text and the date may be blank. */
export type Draft = Omit<Job, 'readings' | 'createdAt' | 'updatedAt' | Tracked> & {
  createdAt: string
  readings: DraftReading[]
}

export type DraftErrors = Partial<Record<string, string>>

export function newDraft(id: string): Draft {
  return {
    id, woNumber: '', client: '', kind: 'repair', date: '', machine: '', serial: '', hours: '', component: '',
    symptoms: '', firstGuess: '', guessResult: '', readings: [], cause: '', fix: '',
    parts: '', lesson: '', photos: [], createdAt: '',
  }
}

export function draftFromJob(job: Job): Draft {
  const { updatedAt: _u, status: _s, completedAt: _c, sessions: _t, ...rest } = job
  return {
    ...rest,
    readings: job.readings.map((r, i) => ({ ...r, key: `saved-${i}`, value: String(r.value) })),
  }
}

/** Keys match the form field ids. Blank reading rows are ignored, not errors. */
export function validate(draft: Draft): DraftErrors {
  const errors: DraftErrors = {}
  if (!draft.woNumber.trim()) errors.woNumber = 'Enter the work order number.'
  if (!draft.client.trim()) errors.client = 'Enter the client.'
  for (const r of draft.readings) {
    if (r.value.trim() && parseNumber(r.value) === null)
      errors[`value-${r.key}`] = 'Enter a number, such as 2100.'
  }
  return errors
}

/**
 * The date is stamped here, so a form left open overnight does not save yesterday.
 * `saved` is the job as it is stored right now, which owns the clock.
 */
export function jobFromDraft(draft: Draft, saved?: Job, now = new Date()): Job {
  const stamp = now.toISOString()
  return {
    ...draft,
    status: saved?.status ?? 'open',
    completedAt: saved?.completedAt ?? '',
    sessions: saved?.sessions ?? [],
    woNumber: draft.woNumber.trim(),
    client: draft.client.trim(),
    machine: draft.machine.trim(),
    date: draft.date || localDate(now),
    guessResult: draft.firstGuess.trim() ? draft.guessResult : '',
    readings: draft.readings.flatMap(({ key: _key, ...r }) => {
      const value = parseNumber(r.value)
      return value === null ? [] : [{ ...r, label: r.label.trim() || 'Reading', value }]
    }),
    createdAt: draft.createdAt || stamp,
    updatedAt: stamp,
  }
}
