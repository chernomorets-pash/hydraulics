import { useEffect, useRef, useState } from 'react'
import type { Job } from '../domain/job'
import { setBenchJobs, showBench } from './session'

export function BenchScreen({ jobs }: { jobs: Job[] }) {
  const place = useRef<HTMLDivElement>(null)
  const [failure, setFailure] = useState('')

  useEffect(() => setBenchJobs(jobs), [jobs])
  useEffect(() => {
    const el = place.current!
    showBench(el).catch(() => setFailure('The simulator could not start. Reload the page and try again.'))
    // Take it off the page without destroying it: it pauses and comes back as it was.
    return () => el.replaceChildren()
  }, [])

  return (
    <main className="bench">
      {failure && <p className="notice error" role="alert">{failure}</p>}
      <div ref={place} />
    </main>
  )
}
