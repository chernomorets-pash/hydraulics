import { useState } from 'react'
import {
  at, caseShare, chargeOf, cutOff, filterReports, flowKept, newestTest, range, RESULTS, show, showDate, showRange, speed, stepFlow,
  TEST_KINDS, topStep, type TestFilters, type TestKind, type TestReport,
} from '../domain/report'
import { testsToCsv } from '../domain/transfer'
import { localDate } from '../domain/job'
import type { JobStore } from '../storage/store'
import { TestCharts } from './TestCharts'

interface Column {
  id: string
  name: string
  unit?: string
  value: (r: TestReport) => number | string | null
  cell?: (r: TestReport) => React.ReactNode
}

const flowAt = (psi: number): Column => ({ id: `f${psi}`, name: `Flow at ${psi}`, unit: 'gpm', value: (r) => at(r, psi, 'flow') })
const COLUMNS: Column[] = [
  { id: 'unit', name: 'Unit', value: (r) => r.unit },
  { id: 'control', name: 'Control', value: (r) => r.control },
  { id: 'wo', name: 'WO', value: (r) => r.woNumber },
  { id: 'rpm', name: 'Speed', unit: 'rpm', value: speed },
  flowAt(500), flowAt(1000), flowAt(2000),
  { id: 'top', name: 'Highest load', unit: 'gpm at psi', value: (r) => (topStep(r) ? stepFlow(topStep(r)!) : null),
    cell: (r) => (topStep(r) ? <>{show(stepFlow(topStep(r)!))} <small>at {topStep(r)!.psi}</small></> : '–') },
  { id: 'kept', name: 'Flow kept', unit: '%', value: flowKept },
  { id: 'case', name: 'Case at 1000', unit: 'gpm', value: (r) => at(r, 1000, 'caseFlow') },
  { id: 'share', name: 'Case share', unit: '% of flow', value: caseShare },
  { id: 'charge', name: 'Charge', unit: 'psi', value: chargeOf },
  { id: 'cut', name: 'Cut-off', unit: 'psi', value: cutOff },
  { id: 'result', name: 'Result', value: (r) => r.result && RESULTS[r.result] },
]

const label = (t: TestReport) => [t.client, t.control, t.date && showDate(t.date).replace(/,? \d{4}$/, '')].filter(Boolean).join(', ')

interface Props {
  tests: TestReport[]
  filters: TestFilters
  onFilter: (f: TestFilters) => void
  store: JobStore
}

export function TestList({ tests, filters, onFilter, store }: Props) {
  const [sort, setSort] = useState({ by: 'date', down: true })
  const [rpm, setRpm] = useState<number | null>(null)
  const [picked, setPicked] = useState('')
  const [problem, setProblem] = useState('')

  if (!tests.length) {
    return <div className="empty"><h2>No tests yet</h2><p>Add a test sheet from the bench and it can be searched and compared here.</p><a className="button main" href="#newtest">Add test</a></div>
  }

  const found = filterReports(tests, filters)
  const column = COLUMNS.find((c) => c.id === sort.by)
  const rows = [...found].sort((a, b) => {
    if (!column) return newestTest(a, b) * (sort.down ? 1 : -1)
    const [x, y] = [column.value(a), column.value(b)]
    // Blanks last, whichever way the column is sorted.
    if (x === null || x === '') return y === null || y === '' ? newestTest(a, b) : 1
    if (y === null || y === '') return -1
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })
    return (sort.down ? -order : order) || newestTest(a, b)
  })
  const sortBy = (id: string) => setSort((s) => ({ by: id, down: s.by === id ? !s.down : true }))

  const kinds = (Object.keys(TEST_KINDS) as TestKind[]).filter((k) => tests.some((t) => t.kind === k))
  const unitsOf = (k: TestKind) => [...new Set(tests.filter((t) => t.kind === k).map((t) => t.unit))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  const count = (pick: string) => filterReports(tests, { text: '', pick, control: '' }).length
  const controls = [...new Set(filterReports(tests, { ...filters, text: '', control: '' }).map((t) => t.control).filter(Boolean))].sort()

  // Only one kind of unit at one speed can be laid on top of each other.
  const oneUnit = found.length > 0 && found.every((t) => t.unit === found[0].unit)
  const speeds = oneUnit ? [...new Set(found.map(speed).filter((n) => n !== null))].sort((a, b) => a - b) : []
  const chosenSpeed = speeds.includes(rpm ?? -1) ? rpm! : speeds.toSorted((a, b) => found.filter((t) => speed(t) === b).length - found.filter((t) => speed(t) === a).length)[0]
  const compared = oneUnit ? found.filter((t) => speed(t) === (chosenSpeed ?? null)).sort(newestTest) : []
  const chosen = compared.find((t) => t.id === picked) ?? compared[0]

  const normal: [string, string, string][] = [
    ['Case flow at 1000 psi', showRange(range(compared.map((t) => at(t, 1000, 'caseFlow')))), 'gpm'],
    ['Flow at 1000 psi', showRange(range(compared.map((t) => at(t, 1000, 'flow')))), 'gpm'],
    ['Flow kept, low to high pressure', showRange(range(compared.map(flowKept)), 0), '%'],
    ['Charge pressure', showRange(range(compared.map(chargeOf)), 0), 'psi'],
    ['Cut-off', showRange(range(compared.map(cutOff)), 0), 'psi'],
  ]

  const columns = COLUMNS.filter((c) => !(oneUnit && c.id === 'unit') && rows.some((r) => ![null, ''].includes(c.value(r) as string | null)))

  return (
    <>
      <div className="find">
        <input id="test-search" type="search" aria-label="Search the tests" placeholder="Client, WO, serial, model code, date…"
          value={filters.text} onChange={(e) => onFilter({ ...filters, text: e.target.value })} />
        <select id="test-pick" aria-label="Pump or motor" value={filters.pick} onChange={(e) => onFilter({ ...filters, pick: e.target.value, control: '' })}>
          <option value="">All pumps and motors ({tests.length})</option>
          {kinds.map((k) => (
            <optgroup key={k} label={`${TEST_KINDS[k]}s`}>
              <option value={`kind:${k}`}>All {TEST_KINDS[k].toLowerCase()}s ({count(`kind:${k}`)})</option>
              {unitsOf(k).map((u) => <option key={u} value={`unit:${u}`}>{u} ({count(`unit:${u}`)})</option>)}
            </optgroup>
          ))}
        </select>
        {controls.length > 1 && (
          <select id="test-control" aria-label="Control" value={filters.control} onChange={(e) => onFilter({ ...filters, control: e.target.value })}>
            <option value="">Any control</option>
            {controls.map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
      </div>

      {!found.length && <div className="empty"><p>No tests match.</p><button onClick={() => onFilter({ text: '', pick: '', control: '' })}>Clear search</button></div>}

      {chosen && (
        <section className="compare" aria-label="Comparison">
          <div className="row">
            <h2>{chosen.unit}</h2>
            <span className="meta">{compared.length} {compared.length === 1 ? 'test' : 'tests'}{chosenSpeed ? ` at ${chosenSpeed} rpm` : ''}</span>
          </div>
          {speeds.length > 1 && (
            <div className="strip" role="group" aria-label="Test speed">
              {speeds.map((s) => <button key={s} aria-pressed={s === chosenSpeed} onClick={() => setRpm(s)}>{s} rpm</button>)}
            </div>
          )}
          <dl className="readings">
            {normal.filter(([, value]) => value !== '–').map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}<small>{unit}</small></dd></div>)}
          </dl>
          {compared.length > 1 && (
            <div className="strip" role="group" aria-label="Test shown in red">
              {compared.map((t) => (
                <button key={t.id} aria-pressed={t === chosen} onClick={() => setPicked(t.id)}>
                  {label(t)}{compared.some((o) => o !== t && label(o) === label(t)) && `, ${t.serial || 'no serial'}`}
                </button>
              ))}
            </div>
          )}
          <TestCharts tests={compared} chosen={chosen} />
        </section>
      )}

      {rows.length > 0 && (
        <section>
          <p className="meta tabletop">{rows.length} {rows.length === 1 ? 'test' : 'tests'}{!oneUnit && '. Choose one pump or motor to see its pressure curves.'}</p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[{ id: 'date', name: 'Test' } as Column, ...columns].map((c) => (
                    <th key={c.id} scope="col" className={c.id === 'date' ? 'name' : ''} aria-sort={sort.by === c.id ? (sort.down ? 'descending' : 'ascending') : undefined}>
                      <button onClick={() => sortBy(c.id)}>{c.name}<span aria-hidden="true">{sort.by === c.id ? (sort.down ? ' ↓' : ' ↑') : ''}</span>{c.unit && <small>{c.unit}</small>}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className="name"><a href={`#test-${r.id}`}>{r.client || r.unit}</a><small>{showDate(r.date)}{r.unsure && ', check'}</small></th>
                    {columns.map((c) => {
                      const v = c.value(r)
                      return <td key={c.id} className={typeof v === 'number' ? 'number' : ''}>{c.cell ? c.cell(r) : typeof v === 'number' ? show(v) : v || '–'}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer>
            <p>Flow is the average of side A and side B. Flow kept is flow at the highest load divided by flow at the lowest.</p>
            {store.download && <div className="actions"><button onClick={() => {
              setProblem('')
              store.download!(`bench-tests-${localDate()}.csv`, testsToCsv(rows)).catch(() => setProblem('The file was not saved.'))
            }}>Spreadsheet of these tests (CSV)</button></div>}
            {problem && <p className="error" role="alert">{problem}</p>}
          </footer>
        </section>
      )}
    </>
  )
}
