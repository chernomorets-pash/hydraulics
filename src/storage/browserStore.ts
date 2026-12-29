import { parseJob } from '../domain/job'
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
  const request = indexedDB.open(name, 1)
  request.onupgradeneeded = () => {
    request.result.createObjectStore('jobs', { keyPath: 'id' })
    request.result.createObjectStore('photos')
  }
  return promisify(request)
}

/** Keeps everything in this browser. Used when the app runs on ordinary web hosting. */
export async function createBrowserStore(name = 'hydraulics-fault-log'): Promise<JobStore> {
  const db = await open(name)
  // Asks the browser not to clear the log when the disk is low; it may refuse.
  void navigator.storage?.persist?.().catch(() => false)

  const listeners = new Set<() => void>()
  const write = async (table: 'jobs' | 'photos', change: (s: IDBObjectStore) => void) => {
    const tx = db.transaction(table, 'readwrite')
    change(tx.objectStore(table))
    await finished(tx)
    if (table === 'jobs') listeners.forEach((l) => l())
  }

  return {
    place: 'Saved in this browser only. Download a backup now and then.',
    subscribe(next, fail) {
      const load = () => {
        promisify(db.transaction('jobs').objectStore('jobs').getAll())
          .then((rows) => listeners.has(load) && next(rows.map(parseJob).filter((j) => j !== null)))
          .catch(() => fail('The saved jobs could not be read from this browser.'))
      }
      listeners.add(load)
      load()
      return () => listeners.delete(load)
    },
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
