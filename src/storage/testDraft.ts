import { newReport, type ReportDraft } from '../domain/report'

/** The unsaved test form, one per test, so a reload does not lose the typing. Memory is the fallback. */
const KEY = 'bench-test-drafts'
let memory: Record<string, ReportDraft> = {}

function all(): Record<string, ReportDraft> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof stored === 'object' && stored !== null) return stored as Record<string, ReportDraft>
  } catch { /* blocked or damaged storage: use memory */ }
  return memory
}

function keep(drafts: Record<string, ReportDraft>) {
  memory = drafts
  try {
    localStorage.setItem(KEY, JSON.stringify(drafts))
  } catch { /* memory still has them */ }
}

export function loadTestDraft(slot: string): ReportDraft | null {
  const d = all()[slot]
  return d && typeof d.id === 'string' && Array.isArray(d.steps) && Array.isArray(d.photos) ? { ...newReport(d.id), ...d } : null
}
export const keepTestDraft = (slot: string, draft: ReportDraft) => keep({ ...all(), [slot]: draft })
export function dropTestDraft(slot: string): void {
  const { [slot]: _gone, ...rest } = all()
  keep(rest)
}
