import { parseJob } from '../domain/job'
import { parseReport } from '../domain/report'
import type { JobStore } from './store'

const promisify = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })

/** Waits for the transaction itself, so "saved" means it is on disk. */
const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
  })

async function open(name: string): Promise<IDBDatabase> {
  const request = indexedDB.open(name, 2)
  request.onupgradeneeded = () => {
    const made = request.result.objectStoreNames
    if (!made.contains('jobs')) request.result.createObjectStore('jobs', { keyPath: 'id' })
    if (!made.contains('photos')) request.result.createObjectStore('photos')
    if (!made.contains('tests')) request.result.createObjectStore('tests', { keyPath: 'id' })
  }
  const db = await promisify(request)
  // Lets a newer version of the app in another tab upgrade the database.
  db.onversionchange = () => db.close()
  return db
}

/** Keeps everything in this browser. Used when the app runs on ordinary web hosting. */
export async function createBrowserStore(name = 'hydraulics-fault-log'): Promise<JobStore> {
  const db = await open(name)
  // Asks the browser not to clear the log when the disk is low; it may refuse.
  void navigator.storage?.persist?.().catch(() => false)

  const listeners = { jobs: new Set<() => void>(), tests: new Set<() => void>() }
  const write = async (table: 'jobs' | 'tests' | 'photos', change: (s: IDBObjectStore) => void) => {
    const tx = db.transaction(table, 'readwrite')
    change(tx.objectStore(table))
    await finished(tx)
    if (table !== 'photos') listeners[table].forEach((l) => l())
  }
  const watch = <T>(table: 'jobs' | 'tests', parse: (v: unknown) => T | null) =>
    (next: (rows: T[]) => void, fail: (message: string) => void) => {
      const load = () => {
        promisify<unknown[]>(db.transaction(table).objectStore(table).getAll())
          .then((rows) => listeners[table].has(load) && next(rows.map(parse).filter((r) => r !== null)))
          .catch(() => fail('Your saved records could not be read from this browser.'))
      }
      listeners[table].add(load)
      load()
      return () => listeners[table].delete(load)
    }

  return {
    place: 'Saved in this browser only. Download a backup now and then.',
    subscribe: watch('jobs', parseJob),
    subscribeTests: watch('tests', parseReport),
    saveTest: (test) => write('tests', (s) => s.put(test)),
    removeTest: (id) => write('tests', (s) => s.delete(id)),
    save: (job) => write('jobs', (s) => s.put(job)),
    remove: (id) => write('jobs', (s) => s.delete(id)),
    async savePhoto(photo) {
      const id = crypto.randomUUID()
      await write('photos', (s) => s.put(photo, id))
      return id
    },
    async photoUrl(id) {
      const blob: unknown = await promisify(db.transaction('photos').objectStore('photos').get(id))
      if (!(blob instanceof Blob)) throw new Error('Photo not found')
      return URL.createObjectURL(blob)
    },
    removePhoto: (id) => write('photos', (s) => s.delete(id)),
    async download(filename, text) {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([text]))
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    },
  }
}
