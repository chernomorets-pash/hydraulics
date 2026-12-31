import { useState } from 'react'
import { jobTitle, type Job } from '../domain/job'
import {
  alike, at, caseShare, cutOff, flowKept, range, RESULTS, sameOrder, show, showDate, showRange, speed, STEP_FIELDS,
  TEST_KINDS, type Step, type TestReport,
} from '../domain/report'
import type { JobStore } from '../storage/store'
import { Photo } from './Photo'
import { Symbol } from './Symbol'
import { TestCharts } from './TestCharts'

interface Props {
  test: TestReport
  tests: TestReport[]
  jobs: Job[]
  store: JobStore
  onCompare: () => void
  onDelete: () => Promise<void>
}

export function TestDetail({ test, tests, jobs, store, onCompare, onDelete }: Props) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const others = alike(tests, test)
  const job = jobs.find((j) => sameOrder(j.woNumber, test.woNumber))
  const open = test.kind === 'open'
  const share = caseShare(test)

  const act = async (work: () => Promise<void>, failed: string) => {
    setBusy(true)
    setProblem('')
    try {
      await work()
    } catch {
      setProblem(failed)
    }
    setBusy(false)
  }

  const names: Record<keyof Step, string> = {
    psi: 'Pressure, psi', rpm: 'Speed, rpm', temp: 'Oil, °F', flowA: open ? 'Flow, gpm' : 'Flow A, gpm', flowB: 'Flow B, gpm',
    charge: 'Charge, psi', caseFlow: 'Case flow, gpm',
  }
  const fields = STEP_FIELDS.filter((f) => test.steps.some((s) => s[f] !== null))
  const usual = (s: Step) => (s.psi === null ? null : range(others.map((o) => at(o, s.psi!, 'caseFlow'))))
  const compares = test.steps.some((s) => usual(s))

  const facts: [string, string][] = [
    ['Model', test.model], ['Control', test.control], ['Serial', test.serial], ['Rotation', test.rotation],
    ['Displacement', [test.ratedCc && `${test.ratedCc} cc rated`, test.testCc && `${test.testCc} tested`].filter(Boolean).join(', ')],
    [open ? 'Load sense setting' : 'Charge setting', test.setting === null ? '' : `${test.setting} psi`],
    ['Cut-off', cutOff(test) === null ? '' : `${cutOff(test)} psi`],
    ['Checks done', test.checks.join(', ')],
  ]

  return (
    <article className="detail testsheet">
      <a className="back" href="#stats">All tests</a>
      <header>
        <div>
          <h2>{test.unit}</h2>
          <p className="client">{[test.brand, test.client, test.woNumber && `WO ${test.woNumber}`].filter(Boolean).join(' · ')}</p>
          <p className="meta">{[TEST_KINDS[test.kind], showDate(test.date), test.result && RESULTS[test.result]].filter(Boolean).join(' · ')}</p>
          {job && <p><a href={`#job-${job.id}`}>Open {jobTitle(job)}</a></p>}
        </div>
        <figure className="kind"><Symbol of={test.kind === 'motor' ? 'motor' : 'pump'} /></figure>
      </header>

      {test.unsure && (
        <div className="notice check">
          <h3>Check against the paper sheet</h3>
          <p className="text">{test.unsure}</p>
          <div className="actions">
            <a className="button" href={`#edittest-${test.id}`}>Correct it</a>
            <button disabled={busy} onClick={() => act(() => store.saveTest({ ...test, unsure: '', updatedAt: new Date().toISOString() }), 'That was not saved. Try again.')}>It is right</button>
          </div>
        </div>
      )}

      <dl className="readings">
        <div><dt>Flow kept</dt><dd>{show(flowKept(test))} %<small>{test.efficiency !== null && `${test.efficiency} % on the sheet`}</small></dd></div>
        <div><dt>Case flow at 1000 psi</dt><dd>{show(at(test, 1000, 'caseFlow'))} gpm<small>{share !== null && `${show(share)} % of pump flow`}</small></dd></div>
        {others.length > 0 && <div><dt>Others of this type</dt><dd>{showRange(range(others.map((o) => at(o, 1000, 'caseFlow'))))} gpm<small>{others.length} at {speed(test)} rpm</small></dd></div>}
      </dl>

      <section>
        <h3>Readings</h3>
        <div className="scroll">
          <table>
            <thead><tr>{fields.map((f) => <th key={f} scope="col">{names[f]}</th>)}{compares && <th scope="col">Case flow, other tests</th>}</tr></thead>
            <tbody>
              {test.steps.map((s, i) => (
                <tr key={i}>
                  {fields.map((f) => (f === 'psi' ? <th key={f} scope="row">{show(s.psi)}</th> : <td key={f} className="number">{show(s[f])}</td>))}
                  {compares && <td className="number">{showRange(usual(s))}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section><TestCharts tests={[test, ...others]} chosen={test} /></section>

      <section>
        <h3>Unit</h3>
        <dl className="facts">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
      {test.notes && <section><h3>Notes</h3><p className="text">{test.notes}</p></section>}
      {test.photos.length > 0 && (
        <section>
          <h3>Test sheet</h3>
          <div className="papers">{test.photos.map((id, i) => <Photo key={id} id={id} store={store} alt={`Test sheet, photo ${i + 1}`} />)}</div>
        </section>
      )}

      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="actions">
        <button className="main" onClick={onCompare}>Compare all {test.unit}</button>
        <a className="button" href={`#edittest-${test.id}`}>Edit</a>
        {asking ? (
          <>
            <button className="danger" disabled={busy} onClick={() => act(onDelete, 'That was not deleted. Try again.')}>Delete for good</button>
            <button onClick={() => setAsking(false)}>Keep it</button>
          </>
        ) : <button onClick={() => setAsking(true)}>Delete</button>}
      </div>
    </article>
  )
}
