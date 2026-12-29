import { describe, expect, it } from 'vitest'
import { draftFromJob, jobFromDraft, newDraft, validate } from './draft'
import { guessRecord, localDate, machineHistory, parseJob, type Job } from './job'
import { filterJobs } from './search'
import { jobsToImport, parseBackup, toBackup, toCsv } from './transfer'
import { convert, formatConverted, formatNumber, parseNumber } from './units'

const job = (over: Partial<Job> = {}): Job => ({
  ...jobFromDraft({ ...newDraft('j1'), woNumber: '1001', client: 'Acme', machine: 'Excavator 12', symptoms: 'Slow boom' },
    undefined, new Date('2026-05-01T12:00:00Z')),
  ...over,
})

describe('units', () => {
  it.each([
    [100, 'bar', 1450.377, 'psi'],
    [3000, 'psi', 206.843, 'bar'],
    [21, 'MPa', 3045.792, 'psi'],
    [10, 'US gpm', 37.854, 'L/min'],
    [100, 'L/min', 26.417, 'US gpm'],
    [100, '°C', 212, '°F'],
    [-40, '°F', -40, '°C'],
  ])('converts %d %s', (value, unit, expected, to) => {
    const c = convert(value, unit)
    expect(c?.unit).toBe(to)
    expect(c?.value).toBeCloseTo(expected, 2)
  })
  it('has no counterpart for rpm or unknown units', () => {
    expect(convert(1800, 'rpm')).toBeNull()
    expect(convert(1, 'toString')).toBeNull()
    expect(formatConverted(1800, 'rpm')).toBe('')
  })
  it('formats by size', () => {
    expect([206.84, 21.44, 3.456, 0].map(formatNumber)).toEqual(['207', '21.4', '3.46', '0'])
  })
  it.each([['2100', 2100], ['2,100', 2100], ['1,5', 1.5], ['1 200', 1200], ['-.5', -0.5], ['12,345.6', 12345.6],
    ['', null], ['abc', null], ['1.2.3', null], ['1e5', null]])('parses %j', (text, expected) => {
    expect(parseNumber(text)).toBe(expected)
  })
})

describe('drafts', () => {
  it('needs a work order number and client, and real numbers', () => {
    const d = newDraft('x')
    d.readings = [
      { key: 'a', label: '', quantity: 'pressure', value: 'high', unit: 'psi' },
      { key: 'b', label: '', quantity: 'pressure', value: '', unit: 'psi' },
    ]
    expect(Object.keys(validate(d))).toEqual(['woNumber', 'client', 'value-a'])
  })
  it('stamps the local date at save and drops blank readings', () => {
    const now = new Date(2026, 0, 5, 23, 30)
    const d = { ...newDraft('x'), machine: ' M ', readings: [
      { key: 'a', label: '', quantity: 'pressure' as const, value: '2,100', unit: 'psi' },
      { key: 'b', label: 'Pump flow', quantity: 'flow' as const, value: '', unit: 'L/min' },
    ] }
    const j = jobFromDraft(d, undefined, now)
    expect(j.date).toBe('2026-01-05')
    expect(localDate(now)).toBe('2026-01-05')
    expect(j.machine).toBe('M')
    expect(j.readings).toEqual([{ label: 'Reading', quantity: 'pressure', value: 2100, unit: 'psi' }])
  })
  it('keeps the creation time when edited', () => {
    const edited = jobFromDraft(draftFromJob(job()), job(), new Date('2026-06-01T00:00:00Z'))
    expect(edited.createdAt).toBe(job().createdAt)
    expect(edited.updatedAt).toBe('2026-06-01T00:00:00.000Z')
  })
})

describe('jobs', () => {
  it('rejects or repairs data it does not recognise', () => {
    expect(parseJob(null)).toBeNull()
    expect(parseJob({ id: '../x', machine: 'M' })).toBeNull()
    const j = parseJob({ id: 'a', machine: 'M', component: 'constructor', readings: [{ value: '5' }, { value: 5 }] })
    expect(j?.component).toBe('')
    expect(j?.readings).toHaveLength(1)
  })
  it('finds machine history regardless of case', () => {
    const a = job(), b = job({ id: 'j2', machine: 'excavator 12 ' }), c = job({ id: 'j3', machine: 'Loader' })
    expect(machineHistory([a, b, c], a).map((j) => j.id)).toEqual(['j2'])
  })
  it('scores first diagnoses', () => {
    expect(guessRecord([job({ guessResult: 'right' }), job({ guessResult: 'wrong' }), job()])).toEqual({ right: 1, scored: 2 })
  })
  it('searches all words in any order and applies filters', () => {
    const jobs = [job({ cause: 'Worn piston shoes' }), job({ id: 'j2', component: 'valve' })]
    const find = (text: string, component: '' | 'valve' = '') =>
      filterJobs(jobs, { text, component }).map((j) => j.id)
    expect(find('SHOES excavator')).toEqual(['j1'])
    expect(find('acme 1001')).toHaveLength(2)
    expect(find('', 'valve')).toEqual(['j2'])
    expect(find('nothing')).toEqual([])
  })
})

describe('export and import', () => {
  it('escapes quotes and formulas in CSV', () => {
    const csv = toCsv([job({ cause: '=HYPERLINK("x")', readings: [{ label: 'System pressure', quantity: 'pressure', value: 3000, unit: 'psi' }] })])
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv).toContain('System pressure: 3000 psi (207 bar)')
  })
  it('round-trips a backup', () => {
    expect(parseBackup(toBackup([job()]))).toEqual([job()])
    expect(() => parseBackup('{}')).toThrow(/not a fault log/)
    expect(() => parseBackup('null')).toThrow(/not a fault log/)
    expect(() => parseBackup('nope')).toThrow(/not a fault log/)
  })
  it('imports only new or newer jobs and keeps stored photos', () => {
    const stored = [job({ photos: ['p1'] })]
    expect(jobsToImport(stored, [job()])).toEqual([])
    expect(jobsToImport(stored, [job({ updatedAt: '2027-01-01T00:00:00Z' })])[0].photos).toEqual(['p1'])
    expect(jobsToImport(stored, [job({ id: 'n', photos: ['gone'] })])[0].photos).toEqual([])
  })
})
