import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { validate, type Draft, type DraftErrors, type DraftReading } from '../domain/draft'
import { COMPONENTS, GUESS_RESULTS, KINDS, localDate, READING_PRESETS, type Component, type GuessResult } from '../domain/job'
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
  clients: string[]
  /** Says who already has this work order number. */
  duplicate: (woNumber: string) => string
  store: JobStore
  onSave: (draft: Draft, startClock: boolean) => Promise<void>
  onCancel: (draft: Draft) => void
}

type TextField = 'woNumber' | 'client' | 'machine' | 'serial' | 'hours' | 'symptoms' | 'firstGuess' | 'cause' | 'fix' | 'parts' | 'lesson'

export function JobForm({ start, restored, isNew, machines, clients, duplicate, store, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(start)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState<'' | 'saving' | 'photo'>('')
  const hasNotes = Boolean(draft.component || draft.serial || draft.hours || draft.firstGuess || draft.cause || draft.lesson || draft.readings.length)
  const [notesOpen, setNotesOpen] = useState(!isNew && hasNotes)
  const form = useRef<HTMLFormElement>(null)
  const change = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }))

  // Only a form that someone has touched is worth keeping.
  useEffect(() => {
    if (draft !== start) keepDraft(draft)
  }, [draft, start])

  const text = (id: TextField, label: string, opts: { rows?: number; hint?: string; list?: string; caps?: boolean } = {}) => {
    const props = {
      id, value: draft[id], 'aria-invalid': Boolean(errors[id]),
      'aria-describedby': errors[id] ? `${id}-error` : undefined,
      onChange: (e: { target: { value: string } }) => change({ [id]: e.target.value }),
    }
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        {opts.hint && <span className="hint">{opts.hint}</span>}
        {opts.rows ? <textarea rows={opts.rows} {...props} /> : <input list={opts.list} autoComplete="off" autoCapitalize={opts.caps ? 'characters' : 'words'} {...props} />}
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

  async function submit(startClock: boolean) {
    if (busy) return
    const found = validate(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      if (first.startsWith('value-')) flushSync(() => setNotesOpen(true))
      form.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
      return
    }
    setBusy('saving')
    setProblem('')
    try {
      await onSave(draft, startClock)
    } catch {
      setProblem('This job was not saved. Your text is still here; check your connection and try again.')
      setBusy('')
    }
  }

  const warning = duplicate(draft.woNumber)

  return (
    <form className="detail" ref={form} noValidate onSubmit={(e) => {
      e.preventDefault()
      void submit(false)
    }}>
      <h2>{isNew ? 'New work order' : 'Edit work order'}</h2>
      {restored && <p className="notice">Your unsaved text was brought back.</p>}

      <div className="pair">
        <div>
          {text('woNumber', 'Work order number', { caps: true })}
          {warning && <p className="hint" role="status">{warning}</p>}
        </div>
        {text('client', 'Client', { list: 'clients' })}
        {text('machine', 'Unit', { list: 'machines' })}
        <div className="field">
          <label htmlFor="kind">Type of job</label>
          <select id="kind" value={draft.kind} onChange={(e) => change({ kind: e.target.value === 'inspection' ? 'inspection' : 'repair' })}>
            {Object.entries(KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
      </div>
      <datalist id="clients">{clients.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="machines">{machines.map((m) => <option key={m} value={m} />)}</datalist>
      {text('symptoms', 'Customer description', { rows: 3 })}
      {text('parts', 'Parts list', { rows: 3, hint: 'One part per line. Leave it empty if not known yet.' })}
      <div className="field">
        <label htmlFor="photos">Photos</label>
        <span className="hint">The paper work order, data plate or failed part</span>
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
      {(!isNew || draft.fix) && text('fix', 'Work done', { rows: 3 })}

      <details open={notesOpen} onToggle={(e) => setNotesOpen(e.currentTarget.open)}>
        <summary>Diagnosis notes</summary>
        <div className="notes">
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
        <div className="pair">
          {text('serial', 'Serial number')}
          {text('hours', 'Machine hours')}
          <div className="field">
            <label htmlFor="date">Date received</label>
            <span className="hint">Today unless you change it</span>
            <input id="date" type="date" value={draft.date || localDate()} onChange={(e) => change({ date: e.target.value })} />
          </div>
        </div>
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
        {text('cause', 'Cause', { rows: 2, hint: 'The root cause, not just the failed part' })}
          {draft.firstGuess.trim() && (
            <div className="field">
              <label htmlFor="guessResult">Your first diagnosis was</label>
              <select id="guessResult" value={draft.guessResult} onChange={(e) => change({ guessResult: e.target.value as GuessResult | '' })}>
                <option value="">Not known yet</option>
                {Object.entries(GUESS_RESULTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </div>
          )}
        {text('lesson', 'What you learned', { rows: 2 })}
        </div>
      </details>

      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="actions sticky">
        {isNew && <button className="main" type="button" disabled={Boolean(busy)} onClick={() => submit(true)}>{busy === 'saving' ? 'Saving…' : 'Save and start'}</button>}
        <button className={isNew ? '' : 'main'} type="submit" disabled={Boolean(busy)}>{isNew ? 'Save' : busy === 'saving' ? 'Saving…' : 'Save changes'}</button>
        <button type="button" disabled={Boolean(busy)} onClick={() => onCancel(draft)}>{isNew ? 'Discard' : 'Discard changes'}</button>
      </div>
    </form>
  )
}
