import { describe, expect, it } from 'vitest'
import { draftFromJob, jobFromDraft, newDraft } from './draft'
import { logDate, parseJob, type Job } from './job'
import * as T from './time'
import { toCsv } from './transfer'

const t = (h: number, m = 0, day = 4) => new Date(2026, 4, day, h, m)
const ms = (h: number, m = 0) => (h * 60 + m) * 60_000
const job = (id: string, over: Partial<Job> = {}): Job =>
  ({ ...jobFromDraft({ ...newDraft(id), woNumber: id, client: 'Acme' }, undefined, t(7)), ...over })

describe('work clock', () => {
  it('adds up several stretches, leaving out the breaks', () => {
    let j = T.pauseWork(T.startWork(job('a'), t(8)), t(9, 30))
    j = T.startWork(j, t(10))
    expect(T.isRunning(j)).toBe(true)
    expect(T.workedMs(j, t(10, 45).getTime())).toBe(ms(2, 15))
  })
  it('pauses the running job when another one starts', () => {
    const a = T.startWork(job('a'), t(8))
    const changed = T.switchTo([a, job('b')], 'b', t(9))
    expect(changed.map((j) => [j.id, T.isRunning(j)])).toEqual([['a', false], ['b', true]])
    expect(T.workedMs(changed[0], t(17).getTime())).toBe(ms(1))
  })
  it('ignores a second press', () => {
    const a = T.startWork(job('a'), t(8))
    expect(T.switchTo([a], 'a', t(9))).toEqual([])
    expect(T.startWork(a, t(9))).toBe(a)
    expect(T.pauseWork(job('b'), t(9)).sessions).toEqual([])
  })
  it('stops the clock on completion and cannot restart until reopened', () => {
    const done = T.completeWork(T.startWork(job('a'), t(8)), t(10), ' New seals ')
    expect([done.status, done.fix, logDate(done), T.workedMs(done, t(20).getTime())])
      .toEqual(['completed', 'New seals', '2026-05-04', ms(2)])
    expect(T.switchTo([done], 'a', t(11))).toEqual([])
    expect(T.isRunning(T.startWork(T.reopen(done, t(11)), t(11)))).toBe(true)
  })
  it('counts only today, across midnight', () => {
    const j = job('a', { sessions: [{ start: t(22, 0, 3).toISOString(), end: t(1).toISOString() }] })
    expect(T.workedToday([j], t(12).getTime())).toBe(ms(1))
  })
  it('notices a clock left on overnight', () => {
    const j = T.startWork(job('a'), t(15, 0, 3))
    expect(T.isForgotten(j, t(16, 0, 3).getTime())).toBe(false)
    expect(T.isForgotten(j, t(7).getTime())).toBe(true)
  })
  it('survives a clock that goes backwards', () => {
    const j = T.pauseWork(T.startWork(job('a'), t(8)), t(7))
    expect(T.workedMs(j, t(9).getTime())).toBe(0)
  })
  it('checks times corrected by hand', () => {
    const s = (a: Date, b: Date | null) => ({ start: a.toISOString(), end: b && b.toISOString() })
    const set = (...list: T.Session[]) => () => T.setSessions(job('a'), list, t(12))
    expect(set(s(t(10), t(11)), s(t(8), t(9)))().sessions[0].start).toBe(t(8).toISOString())
    expect(set(s(t(9), t(8)))).toThrow(/after the start/)
    expect(set(s(t(8), t(13)))).toThrow(/future/)
    expect(set(s(t(8), t(10)), s(t(9), t(11)))).toThrow(/overlaps/)
    expect(set({ start: 'x', end: null })).toThrow(/Fill in/)
  })
  it('formats time', () => {
    expect(T.formatClock(ms(1, 5) + 9_900)).toBe('1:05:09')
    expect([ms(2, 15), ms(0, 4)].map(T.formatDuration)).toEqual(['2 h 15 min', '4 min'])
    expect(T.decimalHours(ms(2, 15))).toBe('2.25')
    expect(T.toLocalInput(t(8, 5).toISOString())).toBe('2026-05-04T08:05')
  })
})

it('an open form cannot undo the clock', () => {
  const before = T.startWork(job('a'), t(8))
  const form = { ...draftFromJob(before), client: 'Beta' }
  const saved = jobFromDraft(form, T.pauseWork(before, t(9)), t(10))
  expect(saved.client).toBe('Beta')
  expect(T.isRunning(saved)).toBe(false)
})

it('still reads cases from the first version', () => {
  const old = parseJob({ id: 'x', machine: 'Loader', status: 'fixed', updatedAt: '2026-05-04T18:00:00Z', symptoms: 'Slow' })
  expect(old).toMatchObject({ status: 'completed', completedAt: '2026-05-04T18:00:00Z', sessions: [], woNumber: '' })
})

it('puts decimal hours in the spreadsheet', () => {
  expect(toCsv([T.completeWork(T.startWork(job('77'), t(8)), t(9, 30), '')])).toContain('"77","Acme","Completed","2026-05-04","2026-05-04","1.50"')
})
