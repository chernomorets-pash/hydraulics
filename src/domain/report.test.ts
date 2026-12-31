import { describe, expect, it } from 'vitest'
import {
  alike, caseShare, checkReport, cutOff, filterReports, flowKept, newReport, parseReport, readModel, reportFromDraft, reportToDraft, sameOrder,
  type TestReport,
} from './report'
import { parseBackupTests, testsToCsv, toBackup } from './transfer'

const step = (psi: number, flow: number, caseFlow: number | null = null, rpm = 1200) =>
  ({ psi, rpm, temp: 90, flowA: flow, flowB: flow, charge: 350, caseFlow })
const report = (part: Partial<TestReport> = {}): TestReport => ({
  ...parseReport({ id: 'a', kind: 'closed', unit: '90 Series 100 cc', createdAt: '2026-01-01', updatedAt: '2026-01-01' })!,
  model: '90R100HF1', control: 'HF', client: 'Acme', woNumber: '100', date: '2026-01-02',
  steps: [step(500, 30, 5), step(1000, 30, 6), step(3000, 27, 6), step(5000, 0, 7)], ...part,
})

describe('model codes', () => {
  it.each([
    ['90R100KA1NN80P3K3F00GBA262626-F', '90 Series 100 cc', 'KA', 'closed'],
    ['90L055HF1', '90 Series 55 cc', 'HF', 'closed'],
    ['H1P210LAAA3C2', 'H1P 210 cc', 'AA', 'closed'],
    ['H1B160AAE1AA', 'H1B 160 cc', 'AA', 'motor'],
    ['JRLS60BLS2520NNN', 'Series 45 J-frame 60 cc', 'LS', 'open'],
    ['FRL090CLS2320NNN', 'Series 45 F-frame 90 cc', 'LS', 'open'],
    ['A10VO60DFR/52R', 'A10VO 60 cc', 'DFR', 'open'],
    ['A2FM160/61W', 'A2FM 160 cc', '', 'motor'],
  ])('reads %s', (code, unit, control, kind) => expect(readModel(code)).toMatchObject({ unit, control, kind }))
  it('says nothing about a code it does not know', () => expect(readModel('XYZ1')).toBeNull())
})

describe('a sheet', () => {
  it('works out what matters from the readings', () => {
    expect(flowKept(report())).toBeCloseTo(90)
    expect(caseShare(report())).toBeCloseTo(20)
    expect(cutOff(report())).toBe(5000)
    expect(flowKept(report({ steps: [] }))).toBeNull()
  })
  it('is compared only with the same unit at the same speed', () => {
    const fast = report({ id: 'b', steps: [step(500, 60, 9, 2400)] })
    const same = report({ id: 'c' })
    expect(alike([report(), fast, same, report({ id: 'd', unit: 'H1P 210 cc' })], report())).toEqual([same])
  })
  it('matches a work order with a unit number', () => {
    expect(sameOrder('3579 #1', '3579')).toBe(true)
    expect(sameOrder('', '')).toBe(false)
  })
})

it('finds by words, unit and control', () => {
  const all = [report(), report({ id: 'b', client: 'Beta', control: 'EA', kind: 'motor', unit: 'H1B 160 cc' })]
  const ids = (text: string, pick = '', control = '') => filterReports(all, { text, pick, control }).map((r) => r.id)
  expect(ids('acme 90R100')).toEqual(['a'])
  expect(ids('', 'kind:motor')).toEqual(['b'])
  expect(ids('', 'unit:90 Series 100 cc')).toEqual(['a'])
  expect(ids('', '', 'EA')).toEqual(['b'])
})

describe('typing one in', () => {
  it('keeps every number through the form', () => {
    const r = report({ setting: 350, efficiency: 90 })
    expect(reportFromDraft(reportToDraft(r), new Date(r.updatedAt)).steps).toEqual(r.steps)
  })
  it('drops lines that were not run and catches slips', () => {
    const d = { ...newReport('x'), unit: 'H1P 210 cc' }
    expect(reportFromDraft(d).steps).toEqual([])
    d.steps = d.steps.map((s, i) => (i === 4 ? { ...s, flowA: '3o' } : s))
    expect(Object.keys(checkReport(d))).toEqual(['psi-4', 'flowA-4'])
    expect(checkReport(newReport('x'))).toHaveProperty('unit')
  })
})

it('goes into a backup and a spreadsheet', () => {
  expect(parseBackupTests(toBackup([], [report()]))).toEqual([report()])
  expect(parseBackupTests('{"app":"hydraulics-fault-log","jobs":[]}')).toEqual([])
  expect(testsToCsv([report()])).toContain('"90 Series 100 cc"')
})
