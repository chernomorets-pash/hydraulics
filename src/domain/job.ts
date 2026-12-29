import type { Session } from './time'
import { QUANTITIES, type Quantity } from './units'

export const COMPONENTS = {
  pump: 'Pump',
  motor: 'Motor',
  cylinder: 'Cylinder',
  valve: 'Valve',
  hose: 'Hose or fitting',
  filter: 'Filter or oil',
  electrical: 'Electrical',
  other: 'Tank or other',
} as const
export type Component = keyof typeof COMPONENTS

export const KINDS = { repair: 'Repair', inspection: 'Diagnostic and inspection' } as const
export type Kind = keyof typeof KINDS

export const GUESS_RESULTS = { right: 'Right', partly: 'Partly right', wrong: 'Wrong' } as const
export type GuessResult = keyof typeof GUESS_RESULTS

export interface Reading {
  label: string
  quantity: Quantity
  value: number
  unit: string
}

export interface Job {
  id: string
  woNumber: string
  client: string
  kind: Kind
  status: 'open' | 'completed'
  /** ISO timestamp, empty while the job is open. */
  completedAt: string
  sessions: Session[]
  /** Day the work order was received. Local calendar date, YYYY-MM-DD. */
  date: string
  /** The unit being worked on. */
  machine: string
  serial: string
  hours: string
  component: Component | ''
  /** The customer's description of the failure. */
  symptoms: string
  /** The mechanic's own diagnosis, written before looking anything up. */
  firstGuess: string
  guessResult: GuessResult | ''
  readings: Reading[]
  cause: string
  /** The work that was done. */
  fix: string
  parts: string
  lesson: string
  /** Ids understood by the active store. */
  photos: string[]
  createdAt: string
  updatedAt: string
}

export const READING_PRESETS: { label: string; quantity: Quantity }[] = [
  { label: 'System pressure', quantity: 'pressure' },
  { label: 'Standby pressure', quantity: 'pressure' },
  { label: 'Charge pressure', quantity: 'pressure' },
  { label: 'Load-sense pressure', quantity: 'pressure' },
  { label: 'Pump flow', quantity: 'flow' },
  { label: 'Case drain flow', quantity: 'flow' },
  { label: 'Oil temperature', quantity: 'temperature' },
  { label: 'Shaft speed', quantity: 'speed' },
]

/** Today in the viewer's own time zone (toISOString would give the UTC day). */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function parseReading(v: unknown): Reading | null {
  if (!isObject(v) || typeof v.value !== 'number' || !Number.isFinite(v.value)) return null
  const q = str(v.quantity)
  return {
    label: str(v.label),
    quantity: Object.hasOwn(QUANTITIES, q) ? (q as Quantity) : 'other',
    value: v.value,
    unit: str(v.unit),
  }
}

const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v))

function parseSession(v: unknown): Session | null {
  if (!isObject(v) || !isTime(v.start)) return null
  if (v.end === null) return { start: v.start, end: null }
  return isTime(v.end) ? { start: v.start, end: v.end } : null
}

/** Turns stored or imported data into a Job, or null when it is not one. */
export function parseJob(v: unknown): Job | null {
  if (!isObject(v)) return null
  const id = str(v.id)
  if (!/^[A-Za-z0-9-]{1,64}$/.test(id) || !(str(v.woNumber) || str(v.client) || str(v.machine))) return null
  const component = str(v.component)
  const guess = str(v.guessResult)
  const createdAt = str(v.createdAt)
  const updatedAt = str(v.updatedAt) || createdAt
  // The first version of the app called this "fixed" and did not store when.
  const completed = v.status === 'completed' || v.status === 'fixed'
  return {
    id,
    woNumber: str(v.woNumber),
    client: str(v.client),
    kind: v.kind === 'inspection' ? 'inspection' : 'repair',
    status: completed ? 'completed' : 'open',
    completedAt: completed ? str(v.completedAt) || updatedAt : '',
    sessions: Array.isArray(v.sessions) ? v.sessions.map(parseSession).filter((s) => s !== null) : [],
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(v.date)) ? str(v.date) : '',
    machine: str(v.machine),
    serial: str(v.serial),
    hours: str(v.hours),
    component: Object.hasOwn(COMPONENTS, component) ? (component as Component) : '',
    symptoms: str(v.symptoms),
    firstGuess: str(v.firstGuess),
    guessResult: Object.hasOwn(GUESS_RESULTS, guess) ? (guess as GuessResult) : '',
    readings: Array.isArray(v.readings) ? v.readings.map(parseReading).filter((r) => r !== null) : [],
    cause: str(v.cause),
    fix: str(v.fix),
    parts: str(v.parts),
    lesson: str(v.lesson),
    photos: Array.isArray(v.photos) ? v.photos.filter((p) => typeof p === 'string') : [],
    createdAt,
    updatedAt,
  }
}

/** The local day a job belongs to in the log. */
export const logDate = (j: Job): string => (isTime(j.completedAt) ? localDate(new Date(j.completedAt)) : j.date)

export const jobTitle = (j: Job): string => (j.woNumber ? `WO ${j.woNumber}` : j.machine || j.client)

export const newestFirst = (a: Job, b: Job): number =>
  logDate(b).localeCompare(logDate(a)) || b.completedAt.localeCompare(a.completedAt) || b.createdAt.localeCompare(a.createdAt)

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Other jobs on the same machine, newest first. */
export function machineHistory(jobs: Job[], job: Job): Job[] {
  if (!job.machine.trim()) return []
  return jobs.filter((j) => j.id !== job.id && sameText(j.machine, job.machine)).sort(newestFirst)
}

/** Another job with this work order number, if there is one. */
export function sameWorkOrder(jobs: Job[], woNumber: string, id: string): Job | undefined {
  return woNumber.trim() ? jobs.find((j) => j.id !== id && sameText(j.woNumber, woNumber)) : undefined
}

/** How often the first diagnosis was fully right, among the jobs that were scored. */
export function guessRecord(jobs: Job[]): { right: number; scored: number } {
  const scored = jobs.filter((j) => j.guessResult)
  return { right: scored.filter((j) => j.guessResult === 'right').length, scored: scored.length }
}
