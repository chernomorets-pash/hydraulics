import { useEffect, useState } from 'react'
import type { JobStore } from '../storage/store'

export function Photo({ id, store, alt }: { id: string; store: JobStore; alt: string }) {
  const [url, setUrl] = useState<string | null>('')
  useEffect(() => {
    let current = true
    let made = ''
    store.photoUrl(id).then(
      (u) => {
        made = u
        if (current) setUrl(u)
        else if (u.startsWith('blob:')) URL.revokeObjectURL(u)
      },
      () => current && setUrl(null),
    )
    return () => {
      current = false
      if (made.startsWith('blob:')) URL.revokeObjectURL(made)
    }
  }, [id, store])
  if (url === null) return <span className="photo missing">Photo unavailable</span>
  return url ? <img className="photo" src={url} alt={alt} onError={() => setUrl(null)} /> : <span className="photo" />
}
