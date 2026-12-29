import { useEffect, useRef, useState } from 'react'
import { validate, type Draft, type DraftErrors, type DraftReading } from '../domain/draft'
import { COMPONENTS, GUESS_RESULTS, localDate, READING_PRESETS, type Component, type GuessResult } from '../domain/job'
import { formatConverted, parseNumber, QUANTITIES, type Quantity } from '../domain/units'
import { keepDraft } from '../storage/drafts'
import { shrinkPhoto } from '../storage/shrinkPhoto'
import type { JobStore } from '../storage/store'
import { Photo } from './Photo'
import { Symbol } from './Symbol'

interface Props {
  start: Draft
  restored: boolean
  isNew: boolean
  machines: string[]
  store: JobStore
  onSave: (draft: Draft) => Promise<void>
  onCancel: (draft: Draft) => void
}

type TextField = 'machine' | 'serial' | 'hours' | 'symptoms' | 'firstGuess' | 'cause' | 'fix' | 'parts' | 'lesson'

export function JobForm({ start, restored, isNew, machines, store, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(start)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState<'' | 'saving' | 'photo'>('')
  const form = useRef<HTMLFormElement>(null)
  const change = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }))

  // Only a form that someone has touched is worth keeping.
  useEffect(() => {
    if (draft !== start) keepDraft(draft)
  }, [draft, start])

  const text = (id: TextField, label: string, opts: { rows?: number; hint?: string; list?: string } = {}) => {
    const props = {
      id, value: draft[id], 'aria-invalid': Boolean(errors[id]),
      'aria-describedby': errors[id] ? `${id}-error` : undefined,
      onChange: (e: { target: { value: string } }) => change({ [id]: e.target.value }),
    }
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        {opts.hint && <span className="hint">{opts.hint}</span>}
        {opts.rows ? <textarea rows={opts.rows} {...props} /> : <input list={opts.list} autoComplete="off" {...props} />}
        {errors[id] && <span className="error" id={`${id}-error`}>{errors[id]}</span>}
      </div>
    )
  }

  const changeReading = (key: string, part: Partial<DraftReading>) =>
    setDraft((d) => ({ ...d, readings: d.readings.map((r) => (r.key === key ? { ...r, ...part } : r)) }))

  const addReading = (label: string, quantity: Quantity) => setDraft((d) => {
    // Carry on in the unit already used in this job (bar people stay in bar).
    const unit = d.readings.findLast((r) => r.quantity === quantity)?.unit ?? QUANTITIES[quantity][0]
    return { ...d, readings: [...d.readings, { key: crypto.randomUUID(), label, quantity, value: '', unit }] }
  })

  async function addPhotos(files: File[]) {
    setBusy('photo')
    setProblem('')
    for (const file of files) {
      try {
        const id = await store.savePhoto(await shrinkPhoto(file))
        setDraft((d) => ({ ...d, photos: [...d.photos, id] }))
      } catch {
        setProblem(`${file.name} could not be added. Try a JPEG or PNG photo.`)
      }
    }
    setBusy('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const found = validate(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      form.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
      return
    }
    setBusy('saving')
    setProblem('')
    try {
      await onSave(draft)
    } catch {
      setProblem('This job was not saved. Your text is still here; check your connection and try again.')
      setBusy('')
    }
  }

  return (
    <form className="detail" ref={form} onSubmit={submit} noValidate>
      <h2>{isNew ? 'New fault' : 'Edit job'}</h2>
      {restored && <p className="notice">Your unsaved text was brought back.</p>}

      <fieldset>
        <legend>The machine</legend>
        <div className="pair">
          {text('machine', 'Machine', { list: 'machines', hint: 'Make, model or your unit name' })}
          {text('serial', 'Serial or unit number', { hint: 'Optional' })}
          {text('hours', 'Machine hours', { hint: 'Optional' })}
          <div className="field">
            <label htmlFor="date">Date</label>
            <span className="hint">Today unless you change it</span>
            <input id="date" type="date" value={draft.date || localDate()} onChange={(e) => change({ date: e.target.value })} />
          </div>
        </div>
        <datalist id="machines">{machines.map((m) => <option key={m} value={m} />)}</datalist>
        <div className="field" role="radiogroup" aria-label="Component">
          <span className="label">Component</span>
          <div className="picks">
            {(Object.keys(COMPONENTS) as Component[]).map((c) => (
              <label key={c} className="pick">
                <input type="radio" name="component" checked={draft.component === c} onChange={() => change({ component: c })} />
                <Symbol of={c} />{COMPONENTS[c]}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>What you found</legend>
        {text('symptoms', 'Symptoms', { rows: 3, hint: 'What it did, when, hot or cold, loaded or not' })}
        {text('firstGuess', 'Your first diagnosis', { rows: 2, hint: 'Write it before you look anything up' })}
        <div className="field">
          <span className="label">Readings</span>
          {draft.readings.map((r) => {
            const number = parseNumber(r.value)
            const error = errors[`value-${r.key}`]
            return (
              <div className="reading" key={r.key}>
                <input className="name" aria-label="Reading name" value={r.label} onChange={(e) => changeReading(r.key, { label: e.target.value })} />
                <input id={`value-${r.key}`} aria-label={`${r.label || 'Reading'} value`} inputMode="decimal" value={r.value}
                  aria-invalid={Boolean(error)} onChange={(e) => changeReading(r.key, { value: e.target.value })} />
                {r.quantity === 'other'
                  ? <input aria-label="Unit" placeholder="Unit" value={r.unit} onChange={(e) => changeReading(r.key, { unit: e.target.value })} />
                  : <select aria-label="Unit" value={r.unit} onChange={(e) => changeReading(r.key, { unit: e.target.value })}>
                      {QUANTITIES[r.quantity].map((u) => <option key={u}>{u}</option>)}
                    </select>}
                <button type="button" aria-label={`Remove ${r.label || 'reading'}`}
                  onClick={() => change({ readings: draft.readings.filter((x) => x.key !== r.key) })}>Remove</button>
                {error ? <span className="error">{error}</span>
                  : number !== null && <span className="hint">{formatConverted(number, r.unit)}</span>}
              </div>
            )
          })}
          <div className="adds">
            {READING_PRESETS.map((p) => (
              <button type="button" key={p.label} onClick={() => addReading(p.label, p.quantity)}>+ {p.label}</button>
            ))}
            <button type="button" onClick={() => addReading('', 'other')}>+ Other</button>
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>The outcome</legend>
        {text('cause', 'Cause', { rows: 2, hint: 'The root cause, not just the failed part' })}
        {text('fix', 'Fix', { rows: 2 })}
        {text('parts', 'Parts used', { rows: 2 })}
        {text('lesson', 'What you learned', { rows: 2 })}
        <div className="pair">
          {draft.firstGuess.trim() && (
            <div className="field">
              <label htmlFor="guessResult">Your first diagnosis was</label>
              <select id="guessResult" value={draft.guessResult} onChange={(e) => change({ guessResult: e.target.value as GuessResult | '' })}>
                <option value="">Not known yet</option>
                {Object.entries(GUESS_RESULTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </div>
          )}
          <div className="field">
            <label htmlFor="status">Status</label>
            <select id="status" value={draft.status} onChange={(e) => change({ status: e.target.value === 'fixed' ? 'fixed' : 'open' })}>
              <option value="open">Open</option>
              <option value="fixed">Fixed</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="photos">Photos</label>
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
      </fieldset>

      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="actions sticky">
        <button className="main" type="submit" disabled={Boolean(busy)}>{busy === 'saving' ? 'Saving…' : 'Save job'}</button>
        <button type="button" disabled={Boolean(busy)} onClick={() => onCancel(draft)}>Discard changes</button>
      </div>
    </form>
  )
}
