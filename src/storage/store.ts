import type { Job } from '../domain/job'
import type { TestReport } from '../domain/report'

/** Where jobs live. The app only ever talks to this interface. */
export interface JobStore {
  /** Shown to the user so they know where their data is. */
  place: string
  /** Calls `next` now and after every change. Returns a function that stops it. */
  subscribe(next: (jobs: Job[]) => void, fail: (message: string) => void): () => void
  save(job: Job): Promise<void>
  remove(id: string): Promise<void>
  /** Bench test sheets, kept apart from the jobs. */
  subscribeTests(next: (tests: TestReport[]) => void, fail: (message: string) => void): () => void
  saveTest(test: TestReport): Promise<void>
  removeTest(id: string): Promise<void>
  savePhoto(photo: Blob): Promise<string>
  photoUrl(id: string): Promise<string>
  removePhoto(id: string): Promise<void>
  /** Null when files cannot be saved from here. */
  download: ((filename: string, text: string) => Promise<void>) | null
}
