import { localDate } from './job'
import { parseNumber } from './units'

/** A pump or motor test sheet from the bench. */
export const TEST_KINDS = { closed: 'Closed loop pump', open: 'Open loop pump', motor: 'Motor' } as const
export type TestKind = keyof typeof TEST_KINDS

export const CHECKS = ['Leaks', 'Mechanical neutral', 'Null control', 'Charge pressure', 'Multifunction', 'Case tag'] as const
export const RESULTS = { pass: 'Pass', fail: 'Fail' } as const
export type Result = keyof typeof RESULTS

/** One line of the sheet. Null is "not written down", which is not the same as zero. */
export interface Step {
  psi: number | null
  rpm: number | null
  temp: number | null
  /** The only flow of an open loop pump. */
  flowA: number | null
  flowB: number | null
  charge: number | null
  caseFlow: number | null
}
export const STEP_FIELDS = ['psi', 'rpm', 'temp', 'flowA', 'flowB', 'charge', 'caseFlow'] as const

export interface TestReport {
  id: string
  kind: TestKind
  brand: string
  /** Family and size, for example "90 Series 100 cc". Tests are compared within one of these. */
  unit: string
  model: string
  control: string
  serial: string
  woNumber: string
  client: string
  /** Local calendar date, YYYY-MM-DD, or empty. */
  date: string
  rotation: string
  ratedCc: string
  testCc: string
  /** Charge pressure setting of a closed loop pump, load sense setting of an open loop one. In psi. */
  setting: number | null
  /** The efficiency as written on the sheet, in percent. */
  efficiency: number | null
  result: Result | ''
  checks: string[]
  steps: Step[]
  notes: string
  /** What still has to be compared with the paper sheet. */
  unsure: string
  photos: string[]
  createdAt: string
  updatedAt: string
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s) => typeof s === 'string') : [])

const parseStep = (v: unknown): Step =>
  Object.fromEntries(STEP_FIELDS.map((f) => [f, isObject(v) ? num(v[f]) : null])) as unknown as Step

/** Turns stored or imported data into a report, or null when it is not one. */
export function parseReport(v: unknown): TestReport | null {
  if (!isObject(v)) return null
  const id = str(v.id)
  if (!/^[A-Za-z0-9-]{1,64}$/.test(id) || !str(v.unit) || !Object.hasOwn(TEST_KINDS, str(v.kind))) return null
  return {
    id,
    kind: v.kind as TestKind,
    brand: str(v.brand), unit: str(v.unit), model: str(v.model), control: str(v.control), serial: str(v.serial),
    woNumber: str(v.woNumber), client: str(v.client),
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(v.date)) ? str(v.date) : '',
    rotation: str(v.rotation), ratedCc: str(v.ratedCc), testCc: str(v.testCc),
    setting: num(v.setting), efficiency: num(v.efficiency),
    result: v.result === 'pass' || v.result === 'fail' ? v.result : '',
    checks: strings(v.checks),
    steps: Array.isArray(v.steps) ? v.steps.map(parseStep) : [],
    notes: str(v.notes), unsure: str(v.unsure), photos: strings(v.photos),
    createdAt: str(v.createdAt), updatedAt: str(v.updatedAt) || str(v.createdAt),
  }
}

const cc = (digits: string) => `${Number(digits)} cc`

/** Reads what a model code says about itself, so the same pump always lands in the same group. */
export function readModel(model: string): Pick<TestReport, 'kind' | 'brand' | 'unit' | 'control' | 'ratedCc'> | null {
  const code = model.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const made = (m: RegExpExecArray | null, kind: TestKind, brand: string, family: string) =>
    m && { kind, brand, unit: `${family} ${cc(m[1])}`, control: m[2] ?? '', ratedCc: String(Number(m[1])) }
  return made(/^90[RL](\d{3})([A-Z]{2})?/.exec(code), 'closed', 'Danfoss', '90 Series')
    ?? made(/^90M[A-Z]?(\d{3})/.exec(code), 'motor', 'Danfoss', '90 Series motor')
    ?? made(/^H1P(\d{3})(?:[LR][A-Z]([A-Z][A-Z0-9]))?/.exec(code), 'closed', 'Danfoss', 'H1P')
    ?? made(/^H1B(\d{3})([A-Z][A-Z0-9])?/.exec(code), 'motor', 'Danfoss', 'H1B')
    ?? made(/^JR[LR]S?(\d{2,3})[A-Z]?(LS|PC)?/.exec(code), 'open', 'Danfoss', 'Series 45 J-frame')
    ?? made(/^FR[LR](\d{3})[A-Z]?(LS|PC)?/.exec(code), 'open', 'Danfoss', 'Series 45 F-frame')
    ?? made(/^A10VS?O(\d{2,3})(DFR|DR|DFLR)?/.exec(code), 'open', 'Rexroth', 'A10VO')
    ?? made(/^A2FM(\d{2,3})/.exec(code), 'motor', 'Rexroth', 'A2FM')
}

// ---- What a sheet says -------------------------------------------------

export type Measure = 'flow' | 'caseFlow' | 'charge'

/** Mean of the sides that were measured. */
export function stepFlow(s: Step): number | null {
  const sides = [s.flowA, s.flowB].filter((n) => n !== null)
  return sides.length ? sides.reduce((a, b) => a + b, 0) / sides.length : null
}
export const measured = (s: Step, m: Measure) => (m === 'flow' ? stepFlow(s) : s[m])

/** Lines where oil still went to the load, lowest pressure first. */
export const loaded = (r: TestReport) =>
  r.steps.filter((s) => s.psi !== null && (stepFlow(s) ?? 0) > 0).sort((a, b) => a.psi! - b.psi!)

export const topStep = (r: TestReport): Step | undefined => loaded(r).at(-1)

/** Pressure where the pump cut its flow to zero. */
export const cutOff = (r: TestReport): number | null => r.steps.find((s) => s.psi !== null && stepFlow(s) === 0)?.psi ?? null

export function at(r: TestReport, psi: number, m: Measure): number | null {
  const step = r.steps.find((s) => s.psi === psi)
  return step ? measured(step, m) : null
}

/** High pressure flow divided by low pressure flow, as on the sheet, in percent. */
export function flowKept(r: TestReport): number | null {
  const steps = loaded(r)
  if (steps.length < 2) return null
  return (stepFlow(steps.at(-1)!)! / stepFlow(steps[0])!) * 100
}

/** Case flow as a share of pump flow at 1000 psi, in percent. */
export function caseShare(r: TestReport): number | null {
  const flow = at(r, 1000, 'flow')
  const leak = at(r, 1000, 'caseFlow')
  return flow && leak !== null ? (leak / flow) * 100 : null
}

/** The speed most of the sheet was run at. */
export function speed(r: TestReport): number | null {
  const count = new Map<number, number>()
  for (const s of r.steps) if (s.rpm !== null) count.set(s.rpm, (count.get(s.rpm) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export const chargeOf = (r: TestReport) => at(r, 1000, 'charge') ?? r.steps.find((s) => s.charge !== null)?.charge ?? null

export interface Range { low: number; high: number; count: number }
export function range(values: (number | null)[]): Range | null {
  const known = values.filter((n) => n !== null)
  return known.length ? { low: Math.min(...known), high: Math.max(...known), count: known.length } : null
}

/** Tests that can fairly be laid beside this one: same unit, same speed. */
export const alike = (all: TestReport[], r: TestReport) =>
  all.filter((o) => o.id !== r.id && o.unit === r.unit && speed(o) === speed(r))

// ---- Words -------------------------------------------------------------

export const show = (n: number | null, digits = 1) => (n === null ? '–' : String(Number(n.toFixed(digits))))
export const showRange = (r: Range | null, digits = 1) =>
  !r ? '–' : show(r.low, digits) === show(r.high, digits) ? show(r.low, digits) : `${show(r.low, digits)} to ${show(r.high, digits)}`
export function showDate(date: string): string {
  if (!date) return 'No date'
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-CA', { day: 'numeric', month: 'short', year: 'numeric' })
}
export const newestTest = (a: TestReport, b: TestReport) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)

/** "3579697 #1" and "3579697" are the same work order. */
const orderNumber = (wo: string) => wo.trim().toLowerCase().split(/[\s#]/)[0]
export const sameOrder = (a: string, b: string) => orderNumber(a) !== '' && orderNumber(a) === orderNumber(b)

// ---- Finding -----------------------------------------------------------

/** `pick` is '', a kind such as "kind:motor", or a unit such as "unit:H1P 210 cc". */
export interface TestFilters { text: string; pick: string; control: string }

export function filterReports(all: TestReport[], f: TestFilters): TestReport[] {
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean)
  return all.filter((r) => {
    if (f.pick.startsWith('kind:') && r.kind !== f.pick.slice(5)) return false
    if (f.pick.startsWith('unit:') && r.unit !== f.pick.slice(5)) return false
    if (f.control && r.control !== f.control) return false
    const text = [r.client, r.woNumber, r.serial, r.brand, r.unit, r.unit.replaceAll(' ', ''), r.model, r.control, TEST_KINDS[r.kind],
      r.date, showDate(r.date), r.result && RESULTS[r.result], r.rotation, r.notes, speed(r) && `${speed(r)} rpm`].join('\n').toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

// ---- Typing one in -----------------------------------------------------

type StepText = Record<(typeof STEP_FIELDS)[number], string>
/** The form's own copy: numbers stay as typed until they are saved. */
export interface ReportDraft extends Omit<TestReport, 'steps' | 'setting' | 'efficiency'> {
  setting: string
  efficiency: string
  steps: StepText[]
}

const text = (n: number | null) => (n === null ? '' : String(n))
const line = (psi = ''): StepText => ({ psi, rpm: '1200', temp: '', flowA: '', flowB: '', charge: '', caseFlow: '' })

export const newReport = (id: string): ReportDraft => ({
  id, kind: 'closed', brand: '', unit: '', model: '', control: '', serial: '', woNumber: '', client: '', date: localDate(),
  rotation: '', ratedCc: '', testCc: '', setting: '', efficiency: '', result: '', checks: [], notes: '', unsure: '', photos: [],
  steps: [line('500'), line('1000'), line('2000'), line('3000'), line(), line()], createdAt: '', updatedAt: '',
})

export function reportToDraft(r: TestReport): ReportDraft {
  const steps = r.steps.map((s) => Object.fromEntries(STEP_FIELDS.map((f) => [f, text(s[f])])) as StepText)
  while (steps.length < 6) steps.push({ ...line(), rpm: '' })
  return { ...r, setting: text(r.setting), efficiency: text(r.efficiency), steps }
}

const VALUES = ['temp', 'flowA', 'flowB', 'charge', 'caseFlow'] as const
/** A line with only its printed pressure and speed was not run. */
const used = (s: StepText) => VALUES.some((f) => s[f].trim())

/** Field ids to messages. Empty when the report can be saved. */
export function checkReport(d: ReportDraft): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!d.unit.trim()) errors.unit = 'Enter the family and size, for example 90 Series 100 cc.'
  const bad = (value: string) => value.trim() !== '' && parseNumber(value) === null
  if (bad(d.setting)) errors.setting = 'This is not a number.'
  if (bad(d.efficiency)) errors.efficiency = 'This is not a number.'
  d.steps.forEach((s, i) => {
    if (!used(s)) return
    if (!s.psi.trim()) errors[`psi-${i}`] = `Line ${i + 1} has readings but no pressure.`
    for (const f of STEP_FIELDS) if (bad(s[f])) errors[`${f}-${i}`] = `Line ${i + 1} has something that is not a number.`
  })
  return errors
}

export function reportFromDraft(d: ReportDraft, now = new Date()): TestReport {
  const value = (s: string) => (s.trim() ? parseNumber(s) : null)
  const trimmed = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as unknown as ReportDraft
  return {
    ...trimmed,
    setting: value(d.setting),
    efficiency: value(d.efficiency),
    steps: d.steps.filter(used).map((s) => Object.fromEntries(STEP_FIELDS.map((f) => [f, value(s[f])])) as unknown as Step),
    createdAt: d.createdAt || now.toISOString(),
    updatedAt: now.toISOString(),
  }
}
