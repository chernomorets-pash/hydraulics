import { newDraft, type Draft } from '../domain/draft'

/**
 * The unsaved form, so a closed tab or dead phone battery does not lose it.
 * Memory is the fallback where browser storage is blocked.
 */
const KEY = 'fault-log-drafts'
type Drafts = Record<string, Draft>
let memory: Drafts = {}

/** One new job and any number of edits can be unfinished at the same time. */
const slotOf = (d: Draft) => (d.createdAt ? d.id : 'new')

const looksLikeDraft = (v: unknown): v is Draft =>
  typeof v === 'object' && v !== null &&
  ['id', 'machine', 'symptoms', 'firstGuess', 'cause', 'fix', 'component']
    .every((k) => typeof (v as Record<string, unknown>)[k] === 'string') &&
  Array.isArray((v as Draft).readings) && Array.isArray((v as Draft).photos)

export function loadDrafts(): Drafts {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof stored === 'object' && stored !== null)
      return Object.fromEntries(Object.entries(stored).filter(([, d]) => looksLikeDraft(d))
        // Fills in fields that did not exist when the draft was kept.
        .map(([slot, d]) => [slot, { ...newDraft(d.id), ...d }]))
  } catch { /* blocked or damaged storage: use memory */ }
  return memory
}

/** `slot` is a saved job's id, or 'new'. */
export const loadDraft = (slot = 'new'): Draft | null => loadDrafts()[slot] ?? null

export function keepDrafts(drafts: Drafts): void {
  memory = drafts
  try {
    localStorage.setItem(KEY, JSON.stringify(drafts))
  } catch { /* memory still has them */ }
}

export const keepDraft = (draft: Draft) => keepDrafts({ ...loadDrafts(), [slotOf(draft)]: draft })

export function dropDraft(draft: Draft): void {
  const { [slotOf(draft)]: _gone, ...rest } = loadDrafts()
  keepDrafts(rest)
}
