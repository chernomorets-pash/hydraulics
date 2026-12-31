import { useEffect, useRef, useState } from 'react'
import type { Job } from '../domain/job'
import {
  CHECKS, checkReport, newReport, readModel, reportFromDraft, reportToDraft, RESULTS, STEP_FIELDS, TEST_KINDS,
  type ReportDraft, type Result, type TestKind, type TestReport,
} from '../domain/report'
import { shrinkPhoto } from '../storage/shrinkPhoto'
import type { JobStore } from '../storage/store'
import { dropTestDraft, keepTestDraft, loadTestDraft } from '../storage/testDraft'
import { Photo } from './Photo'

interface Props {
  /** The test being changed, or undefined for a new one. */
  test: TestReport | undefined
  tests: TestReport[]
  jobs: Job[]
  store: JobStore
  dropPhotos: (before: string[], after: string[]) => void
  onSaved: (test: TestReport) => void
  onCancel: () => void
}

type TextField = 'brand' | 'unit' | 'model' | 'control' | 'serial' | 'woNumber' | 'client' | 'rotation' | 'ratedCc' | 'testCc' | 'setting' | 'efficiency'
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort()

export function TestForm({ test, tests, jobs, store, dropPhotos, onSaved, onCancel }: Props) {
  const slot = test?.id ?? 'new'
  const [start] = useState(() => {
    const restored = loadTestDraft(slot)
    return { draft: restored ?? (test ? reportToDraft(test) : newReport(crypto.randomUUID())), restored: restored !== null }
  })
  const [draft, setDraft] = useState(start.draft)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState<'' | 'saving' | 'photo'>('')
  const form = useRef<HTMLFormElement>(null)
  const change = (part: Partial<ReportDraft>) => setDraft((d) => ({ ...d, ...part }))

  useEffect(() => {
    if (draft !== start.draft) keepTestDraft(slot, draft)
  }, [draft, start, slot])

  const text = (id: TextField, label: string, opts: { hint?: string; list?: string; number?: boolean; caps?: boolean } = {}) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {opts.hint && <span className="hint">{opts.hint}</span>}
      <input id={id} value={draft[id]} list={opts.list} autoComplete="off" inputMode={opts.number ? 'decimal' : undefined}
        autoCapitalize={opts.caps ? 'characters' : 'words'} aria-invalid={Boolean(errors[id])}
        onChange={(e) => {
          if (id !== 'model') return change({ [id]: e.target.value })
          // Fill what the code says, but never over something typed by hand.
          const was = readModel(draft.model)
          const now = readModel(e.target.value)
          const next: Partial<ReportDraft> = { model: e.target.value }
          if (now) {
            for (const f of ['brand', 'unit', 'control', 'ratedCc'] as const) if (!draft[f] || draft[f] === was?.[f]) next[f] = now[f]
            next.kind = now.kind
          }
          change(next)
        }} />
      {errors[id] && <span className="error">{errors[id]}</span>}
    </div>
  )

  const open = draft.kind === 'open'
  const names = { psi: 'Pressure, psi', rpm: 'Speed, rpm', temp: 'Oil, °F', flowA: open ? 'Flow, gpm' : 'Flow A, gpm', flowB: 'Flow B, gpm', charge: 'Charge, psi', caseFlow: 'Case, gpm' }
  const fields = STEP_FIELDS.filter((f) => !open || (f !== 'flowB' && f !== 'charge'))

  async function addPhotos(files: File[]) {
    setBusy('photo')
    setProblem('')
    for (const file of files) {
      try {
        const id = await store.savePhoto(await shrinkPhoto(file, 2000))
        setDraft((d) => ({ ...d, photos: [...d.photos, id] }))
      } catch {
        setProblem(`${file.name} could not be added. Try a JPEG or PNG photo.`)
      }
    }
    setBusy('')
  }

  async function submit() {
    if (busy) return
    const found = checkReport(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) return form.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
    setBusy('saving')
    setProblem('')
    const report = reportFromDraft(open ? { ...draft, steps: draft.steps.map((s) => ({ ...s, flowB: '', charge: '' })) } : draft)
    try {
      await store.saveTest(report)
    } catch {
      setProblem('This test was not saved. Your numbers are still here; check your connection and try again.')
      setBusy('')
      return
    }
    dropTestDraft(slot)
    dropPhotos(test?.photos ?? [], report.photos)
    onSaved(report)
  }

  const lineError = Object.entries(errors).find(([k]) => /-\d+$/.test(k))?.[1]

  return (
    <form className="detail" ref={form} noValidate onSubmit={(e) => {
      e.preventDefault()
      void submit()
    }}>
      <h2>{test ? 'Edit test' : 'Add test'}</h2>
      {start.restored && <p className="notice">Your unsaved numbers were brought back.</p>}

      <div className="pair">
        {text('model', 'Model code', { caps: true, hint: 'Fills in the unit and control when it knows the code' })}
        {text('unit', 'Unit', { list: 'units', hint: 'Tests with the same name are compared' })}
        <div className="field">
          <label htmlFor="kind">Tested as</label>
          <select id="kind" value={draft.kind} onChange={(e) => change({ kind: e.target.value as TestKind })}>
            {Object.entries(TEST_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
        {text('control', 'Control', { caps: true })}
        {text('brand', 'Brand')}
        {text('serial', 'Serial number', { caps: true })}
        {text('woNumber', 'Work order number', { list: 'orders' })}
        {text('client', 'Client', { list: 'clients' })}
        <div className="field">
          <label htmlFor="date">Date</label>
          <input id="date" type="date" value={draft.date} onChange={(e) => change({ date: e.target.value })} />
        </div>
        {text('rotation', 'Rotation', { caps: true })}
        {text('ratedCc', 'Rated displacement, cc')}
        {text('testCc', 'Tested displacement, cc')}
        {text('setting', open ? 'Load sense setting, psi' : 'Charge setting, psi', { number: true })}
        {text('efficiency', 'Efficiency on the sheet, %', { number: true })}
      </div>
      <datalist id="units">{unique(tests.map((t) => t.unit)).map((u) => <option key={u} value={u} />)}</datalist>
      <datalist id="clients">{unique([...tests, ...jobs].map((t) => t.client)).map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="orders">{unique(jobs.map((j) => j.woNumber)).map((w) => <option key={w} value={w} />)}</datalist>

      <section>
        <h3>Readings</h3>
        <p className="hint">Enter 0 flow on the line where the pump cut off. Lines without readings are not saved.</p>
        {lineError && <p className="error" role="alert">{lineError}</p>}
        <div className="scroll">
          <table className="entry">
            <thead><tr>{fields.map((f) => <th key={f} scope="col">{names[f]}</th>)}</tr></thead>
            <tbody>
              {draft.steps.map((s, i) => (
                <tr key={i}>
                  {fields.map((f) => (
                    <td key={f}><input id={`${f}-${i}`} aria-label={`Line ${i + 1} ${names[f]}`} inputMode="decimal" autoComplete="off" value={s[f]}
                      aria-invalid={Boolean(errors[`${f}-${i}`])}
                      onChange={(e) => change({ steps: draft.steps.map((x, n) => (n === i ? { ...x, [f]: e.target.value } : x)) })} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" onClick={() => change({ steps: [...draft.steps, { ...draft.steps.at(-1)!, psi: '', temp: '', flowA: '', flowB: '', charge: '', caseFlow: '' }] })}>Add a line</button>
      </section>

      <div className="field" role="radiogroup" aria-label="Result">
        <span className="label">Result</span>
        <div className="picks">
          {([...Object.entries(RESULTS), ['', 'Not marked']] as [Result | '', string][]).map(([k, label]) => (
            <label key={k} className="pick"><input type="radio" name="result" checked={draft.result === k} onChange={() => change({ result: k })} />{label}</label>
          ))}
        </div>
      </div>
      <div className="field" role="group" aria-label="Checks done">
        <span className="label">Checks done</span>
        <div className="picks">
          {CHECKS.map((c) => (
            <label key={c} className="pick"><input type="checkbox" checked={draft.checks.includes(c)}
              onChange={(e) => change({ checks: CHECKS.filter((x) => (x === c ? e.target.checked : draft.checks.includes(x))) })} />{c}</label>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="notes">Notes</label>
        <textarea id="notes" rows={3} value={draft.notes} onChange={(e) => change({ notes: e.target.value })} />
      </div>
      {(draft.unsure || test?.unsure) && (
        <div className="field">
          <label htmlFor="unsure">Still to check against the paper sheet</label>
          <span className="hint">Clear this when it is settled</span>
          <textarea id="unsure" rows={3} value={draft.unsure} onChange={(e) => change({ unsure: e.target.value })} />
        </div>
      )}
      <div className="field">
        <label htmlFor="photos">Photo of the test sheet</label>
        {draft.photos.length > 0 && (
          <div className="photos">
            {draft.photos.map((id, i) => (
              <figure key={id}>
                <Photo id={id} store={store} alt={`Photo ${i + 1}`} />
                <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => change({ photos: draft.photos.filter((p) => p !== id) })}>Remove</button>
              </figure>
            ))}
          </div>
        )}
        <input id="photos" type="file" accept="image/*" multiple disabled={Boolean(busy)} onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          void addPhotos(files)
        }} />
        {busy === 'photo' && <span className="hint" role="status">Adding photos…</span>}
      </div>

      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="actions sticky">
        <button className="main" type="submit" disabled={Boolean(busy)}>{busy === 'saving' ? 'Saving…' : test ? 'Save changes' : 'Save test'}</button>
        <button type="button" disabled={Boolean(busy)} onClick={() => {
          dropTestDraft(slot)
          dropPhotos(draft.photos, test?.photos ?? [])
          onCancel()
        }}>{test ? 'Discard changes' : 'Discard'}</button>
      </div>
    </form>
  )
}
