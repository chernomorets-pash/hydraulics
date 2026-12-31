import { parseJob } from '../domain/job'
import { parseReport } from '../domain/report'
import type { JobStore } from './store'

/** The parts of the Claude page runtime that this app uses. */
interface Snapshot {
  docs: { data(): Record<string, unknown> | undefined }[]
  metadata: { fromCache: boolean }
}
interface Db {
  doc(path: string): { set(data: object): Promise<void>; delete(): Promise<void> }
  collection(path: string): {
    onSnapshot(next: (s: Snapshot) => void, error: (e: { code: string }) => void): () => void
  }
}
interface Assets {
  upload(blob: Blob): Promise<{ id: string }>
  delete(id: string): Promise<unknown>
}
interface Downloads {
  save(file: { filename: string; data: string }): Promise<unknown>
}
export interface ClaudeRuntime {
  use(name: 'db'): Promise<Db | null>
  use(name: 'assets'): Promise<Assets | null>
  use(name: 'downloads'): Promise<Downloads | null>
  hot?: {
    data?: unknown
    snapshot(take: () => unknown): void
    ready?(start: (data: unknown) => void): void
  }
}
declare global {
  interface Window {
    claude?: ClaudeRuntime
  }
}

/** Keeps jobs with the published Claude page, so they follow the owner between devices. */
export async function createClaudeStore(claude: ClaudeRuntime): Promise<JobStore> {
  const [db, assets, downloads] = await Promise.all([
    claude.use('db'), claude.use('assets'), claude.use('downloads'),
  ])
  if (!db) throw new Error('The log could not be opened. Check that you are signed in to Claude, then reload.')

  const watch = <T>(collection: string, parse: (v: unknown) => T | null) =>
    (next: (rows: T[]) => void, fail: (message: string) => void) => {
      let confirmed = false
      const slow = setTimeout(
        () => fail('Your saved records are slow to arrive. Check your connection; this keeps trying.'), 10_000)
      const stop = db.collection(collection).onSnapshot(
        (snap) => {
          if (!snap.metadata.fromCache) confirmed = true
          if (confirmed) clearTimeout(slow)
          // An empty copy from the cache does not mean that nothing is saved.
          if (!confirmed && snap.docs.length === 0) return
          next(snap.docs.map((d) => parse(d.data())).filter((r) => r !== null))
        },
        () => {
          clearTimeout(slow)
          fail('The connection to your saved records was lost. Reload the page to continue.')
        },
      )
      return () => {
        clearTimeout(slow)
        stop()
      }
    }

  return {
    place: 'Saved with this page in your Claude account.',
    subscribe: watch('jobs', parseJob),
    subscribeTests: watch('testReports', parseReport),
    saveTest: (test) => db.doc(`testReports/${test.id}`).set({ ...test }),
    removeTest: (id) => db.doc(`testReports/${id}`).delete(),
    save: (job) => db.doc(`jobs/${job.id}`).set({ ...job }),
    remove: (id) => db.doc(`jobs/${id}`).delete(),
    async savePhoto(photo) {
      if (!assets) throw new Error('Photos cannot be added from here')
      return (await assets.upload(photo)).id
    },
    photoUrl: async (id) => `/_blob/${encodeURIComponent(id)}`,
    async removePhoto(id) {
      await assets?.delete(id)
    },
    download: downloads && (async (filename, data) => {
      await downloads.save({ filename, data })
    }),
  }
}
