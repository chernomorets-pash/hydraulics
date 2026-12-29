import { COMPONENTS, GUESS_RESULTS, KINDS, localDate, newestFirst, parseJob, type Job } from './job'
import { decimalHours, workedMs } from './time'
import { formatConverted } from './units'

/** Quotes a cell, and stops a spreadsheet from running text that looks like a formula. */
function cell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

const COLUMNS: [string, (j: Job, now: Date) => string][] = [
  ['WO number', (j) => j.woNumber],
  ['Client', (j) => j.client],
  ['Status', (j) => (j.status === 'completed' ? 'Completed' : 'Open')],
  ['Received', (j) => j.date],
  ['Completed', (j) => (j.completedAt ? localDate(new Date(j.completedAt)) : '')],
  ['Hours worked', (j, now) => decimalHours(workedMs(j, now.getTime()))],
  ['Type', (j) => KINDS[j.kind]],
  ['Unit', (j) => j.machine],
  ['Serial or unit no.', (j) => j.serial],
  ['Machine hours', (j) => j.hours],
  ['Component', (j) => (j.component ? COMPONENTS[j.component] : '')],
  ['Customer description', (j) => j.symptoms],
  ['First diagnosis', (j) => j.firstGuess],
  ['First diagnosis was', (j) => (j.guessResult ? GUESS_RESULTS[j.guessResult] : '')],
  ['Readings', (j) => j.readings.map((r) => {
    const other = formatConverted(r.value, r.unit)
    return `${r.label}: ${r.value} ${r.unit}`.trim() + (other ? ` (${other})` : '')
  }).join('; ')],
  ['Cause', (j) => j.cause],
  ['Work done', (j) => j.fix],
  ['Parts', (j) => j.parts],
  ['Lesson', (j) => j.lesson],
  ['Photos', (j) => String(j.photos.length)],
]

/** The leading byte-order mark makes Excel read ° and accents correctly. */
export function toCsv(jobs: Job[], now = new Date()): string {
  const rows = [...jobs].sort(newestFirst).map((j) => COLUMNS.map(([, get]) => cell(get(j, now))))
  return '\uFEFF' + [COLUMNS.map(([h]) => cell(h)), ...rows].map((r) => r.join(',')).join('\r\n')
}

export function toBackup(jobs: Job[], now = new Date()): string {
  return JSON.stringify({ app: 'hydraulics-fault-log', version: 1, exportedAt: now.toISOString(), jobs }, null, 2)
}

/** Throws an Error with a readable message when the file is not a backup. */
export function parseBackup(text: string): Job[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('That file is not a fault log backup.')
  }
  const { app, jobs } = (data ?? {}) as { app?: unknown; jobs?: unknown }
  if (app !== 'hydraulics-fault-log' || !Array.isArray(jobs))
    throw new Error('That file is not a fault log backup.')
  return jobs.map(parseJob).filter((j) => j !== null)
}

/**
 * Jobs to write after an import: new ones, and ones newer than what is stored.
 * Photos are not inside a backup, so a stored job keeps the photos it has.
 */
export function jobsToImport(stored: Job[], incoming: Job[]): Job[] {
  const byId = new Map(stored.map((j) => [j.id, j]))
  return incoming.flatMap((job) => {
    const old = byId.get(job.id)
    if (old && old.updatedAt >= job.updatedAt) return []
    return [{ ...job, photos: old?.photos ?? [] }]
  })
}
